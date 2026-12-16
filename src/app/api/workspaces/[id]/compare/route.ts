import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  COMPARISON_PAYMENT_AMOUNT,
  completePaymentSession,
  computeRequestHash,
  failPaymentSessionRecoverable,
  initiateOrReusePaymentSession,
  verifyPaymentForSession,
} from '@/lib/algorand';
import { compareContractVersionsAI } from '@/lib/ai';
import { computeClauseSideBySideDiff } from '@/lib/diff';
import { normalizeReportRecord } from '@/lib/legacy-adapter';
import type { ContractContextInput, ContractType, DocumentForm } from '@/lib/types';

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const { id } = await ctx.params;
  const xPayment = req.headers.get('x-payment');

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    include: {
      versions: true,
      reports: { orderBy: { createdAt: 'desc' }, take: 5 },
      negotiations: { orderBy: { createdAt: 'desc' }, take: 2 },
    },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  const baseVersionId: string = body?.baseVersionId;
  const revisedVersionId: string = body?.revisedVersionId;
  const paymentSessionIdFromBody: string | undefined = body?.paymentSessionId;

  const baseVer = workspace.versions.find(v => v.id === baseVersionId);
  const revVer = workspace.versions.find(v => v.id === revisedVersionId);

  if (!baseVer || !revVer) {
    return NextResponse.json(
      { error: 'Both base and revised versions must belong to this workspace.' },
      { status: 400 }
    );
  }
  if (baseVer.id === revVer.id) {
    return NextResponse.json(
      { error: 'Select two different versions to compare.' },
      { status: 400 }
    );
  }
  if (!baseVer.contractText || !revVer.contractText) {
    return NextResponse.json(
      {
        error:
          'Raw contract text was purged under Ephemeral Privacy Mode for one of the selected versions, so text comparison cannot run.',
      },
      { status: 422 }
    );
  }

  // Return existing comparison if already generated for this exact pair
  const existingComparison = await prisma.contractComparison.findFirst({
    where: {
      workspaceId: id,
      baseVersionId: baseVer.id,
      revisedVersionId: revVer.id,
    },
    orderBy: { createdAt: 'desc' },
  });
  if (existingComparison && !body?.forceRefresh) {
    return NextResponse.json({
      comparison: existingComparison,
      parsed: JSON.parse(existingComparison.comparisonJson),
      reopened: true,
    });
  }

  const requestHash = computeRequestHash({
    purpose: 'VERSION_COMPARISON',
    workspaceId: id,
    baseHash: baseVer.contentHash,
    revHash: revVer.contentHash,
  });

  let activePaymentSession = null;
  if (paymentSessionIdFromBody) {
    const candidate = await prisma.paymentSession.findUnique({
      where: { id: paymentSessionIdFromBody },
    });
    if (
      candidate &&
      candidate.userId === userId &&
      candidate.purpose === 'VERSION_COMPARISON' &&
      (!candidate.workspaceId || candidate.workspaceId === id) &&
      (candidate.status === 'PAID_PENDING_ANALYSIS' ||
        candidate.status === 'FAILED_RECOVERABLE')
    ) {
      activePaymentSession = candidate;
    }
  }

  if (!activePaymentSession) {
    if (!xPayment) {
      const sessionState = await initiateOrReusePaymentSession({
        userId,
        workspaceId: id,
        versionId: revVer.id,
        purpose: 'VERSION_COMPARISON',
        requestHash,
        amount: COMPARISON_PAYMENT_AMOUNT,
      });

      if (sessionState.state === 'PAID_RECOVERABLE') {
        activePaymentSession = sessionState.session;
      } else if (sessionState.state === 'ALREADY_COMPLETED' && existingComparison) {
        return NextResponse.json({
          comparison: existingComparison,
          parsed: JSON.parse(existingComparison.comparisonJson),
          reopened: true,
        });
      } else if (sessionState.state === 'CHALLENGE') {
        return NextResponse.json(
          {
            error: 'Payment Required',
            paymentSessionId: sessionState.session.id,
            accepts: [sessionState.challenge],
          },
          {
            status: 402,
            headers: {
              'x-accepts-payment': JSON.stringify([sessionState.challenge]),
            },
          }
        );
      }
    } else {
      let txId: string;
      let nonce: string;
      try {
        const proof = JSON.parse(xPayment);
        txId = proof.txId;
        nonce = proof.nonce;
        if (!txId || !nonce) throw new Error('Missing txId or nonce');
      } catch {
        return NextResponse.json(
          { error: 'Malformed X-PAYMENT header' },
          { status: 400 }
        );
      }

      const verified = await verifyPaymentForSession({
        txId,
        nonce,
        userId,
        expectedAmount: COMPARISON_PAYMENT_AMOUNT,
      });
      if (!verified.valid) {
        return NextResponse.json(
          { error: verified.error || 'Payment verification failed' },
          { status: 402 }
        );
      }
      activePaymentSession = verified.session;
    }
  }

  const baseReportRaw = workspace.reports.find(r => r.versionId === baseVer.id) || workspace.reports[0];
  const priorRisks = baseReportRaw
    ? normalizeReportRecord(baseReportRaw).payload.risks
    : [];

  const requestedAmendments = workspace.negotiations
    .map(n => n.editedMarkdown || n.packageJson)
    .join('\n\n')
    .slice(0, 6000);

  const context: ContractContextInput = {
    contractType: (workspace.contractType as ContractType) || 'GENERAL',
    parties: workspace.partiesJson ? JSON.parse(workspace.partiesJson) : [],
    userPartyName: workspace.userPartyName || 'User',
    userRole: workspace.userRole || 'Contract Party',
    governingLaw: workspace.governingLaw || 'Not specified',
    jurisdiction: workspace.jurisdiction || 'Not specified',
    purpose: workspace.purpose || workspace.title,
    documentForm: (workspace.documentForm as DocumentForm) || 'DRAFT',
    userConcerns: workspace.userConcerns || '',
  };

  let semanticComparison;
  try {
    semanticComparison = await compareContractVersionsAI({
      context,
      baseLabel: baseVer.versionLabel,
      baseText: baseVer.contractText,
      revisedLabel: revVer.versionLabel,
      revisedText: revVer.contractText,
      priorRisks,
      requestedAmendments: requestedAmendments || undefined,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Version comparison failed';
    if (activePaymentSession) {
      await failPaymentSessionRecoverable(activePaymentSession.id, msg);
    }
    return NextResponse.json(
      {
        error: `Comparison failed after payment verification: ${msg}`,
        recoverable: Boolean(activePaymentSession),
        paymentSessionId: activePaymentSession?.id ?? null,
      },
      { status: 502 }
    );
  }

  const structuralDiff = computeClauseSideBySideDiff(
    baseVer.contractText,
    revVer.contractText
  );

  const fullComparison = {
    ...semanticComparison,
    structuralDiff,
  };

  const saved = await prisma.contractComparison.create({
    data: {
      workspaceId: id,
      baseVersionId: baseVer.id,
      revisedVersionId: revVer.id,
      summaryVerdict: semanticComparison.overallChangeSummary.slice(0, 400),
      comparisonJson: JSON.stringify(fullComparison),
      paymentSessionId: activePaymentSession?.id ?? null,
    },
  });

  if (activePaymentSession) {
    await completePaymentSession(activePaymentSession.id, {
      comparisonId: saved.id,
      workspaceId: id,
      versionId: revVer.id,
    });
  }

  return NextResponse.json({
    comparison: saved,
    parsed: fullComparison,
  });
}

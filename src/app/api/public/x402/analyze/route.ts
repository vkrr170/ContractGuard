import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  ALGO_NETWORK,
  PAYMENT_AMOUNT,
  PAYMENT_RECEIVER,
  completePaymentSession,
  computeRequestHash,
  failPaymentSessionRecoverable,
  initiateOrReusePaymentSession,
  verifyPaymentForSession,
} from '@/lib/algorand';
import { analyzeContractComprehensive, analyzeTenderDocument } from '@/lib/ai';
import { inspectDocumentCompleteness } from '@/lib/document-inspector';
import type {
  BusinessProfile,
  ContractContextInput,
  ContractType,
  DocumentCompletenessReport,
  FullAnalysisPayload,
  RetentionMode,
} from '@/lib/types';

function defaultContext(contractName: string): ContractContextInput {
  return {
    contractType: 'GENERAL',
    parties: [],
    userPartyName: 'Reviewer',
    userRole: 'Contract Reviewer',
    governingLaw: 'Not specified',
    jurisdiction: 'Not specified',
    purpose: contractName || 'Contract Review',
    documentForm: 'DRAFT',
    userConcerns: '',
  };
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const xPayment = req.headers.get('x-payment');
  const body = await req.json();

  const text: string = typeof body?.text === 'string' ? body.text : '';
  const contractName: string =
    (typeof body?.contractName === 'string' && body.contractName.trim()) ||
    'Untitled Contract';
  const workspaceId: string | undefined = body?.workspaceId || undefined;
  const versionLabel: string = body?.versionLabel || 'v1 — Original';
  const documentKind: string = body?.documentKind || 'MAIN';
  const fileName: string | undefined = body?.fileName || undefined;
  const wasRedacted = Boolean(body?.wasRedacted);
  const retentionMode: RetentionMode =
    body?.retentionMode === 'EPHEMERAL' ? 'EPHEMERAL' : 'PERMANENT';
  const supportingDocs = Array.isArray(body?.supportingDocs)
    ? body.supportingDocs
    : [];
  const paymentSessionIdFromBody: string | undefined =
    body?.paymentSessionId || undefined;

  const context: ContractContextInput = body?.context
    ? {
        contractType: (body.context.contractType || 'GENERAL') as ContractType,
        parties: Array.isArray(body.context.parties) ? body.context.parties : [],
        userPartyName: body.context.userPartyName || 'User',
        userRole: body.context.userRole || 'Contract Party',
        governingLaw: body.context.governingLaw || 'Not specified',
        jurisdiction: body.context.jurisdiction || 'Not specified',
        purpose: body.context.purpose || contractName,
        documentForm:
          body.context.documentForm ||
          (body.context.contractType === 'TENDER'
            ? 'TENDER_DOCUMENT'
            : 'DRAFT'),
        userConcerns: body.context.userConcerns || '',
      }
    : defaultContext(contractName);

  const businessProfile: BusinessProfile | null =
    body?.businessProfile ?? null;

  if (!text || text.trim().length < 50) {
    return NextResponse.json(
      { error: 'Contract text too short or missing (minimum 50 characters).' },
      { status: 400 }
    );
  }

  const completeness: DocumentCompletenessReport = body?.completeness?.status
    ? body.completeness
    : inspectDocumentCompleteness(text);

  if (!completeness.canAnalyze) {
    return NextResponse.json(
      {
        error:
          completeness.warnings[0]?.message ||
          'Document could not be read reliably (likely scanned PDF or blank). Upload OCR text before paying.',
        completeness,
      },
      { status: 422 }
    );
  }

  const purpose =
    context.contractType === 'TENDER' ? 'TENDER_ANALYSIS' : 'CONTRACT_ANALYSIS';
  const contentHash = computeRequestHash({ text: text.trim() });
  const requestHash = computeRequestHash({
    contentHash,
    contractType: context.contractType,
    userRole: context.userRole,
    governingLaw: context.governingLaw,
    workspaceId: workspaceId || null,
  });

  // ── 1. Check explicit recovery retry session ──────────────────────────────
  let activePaymentSession:
    | Awaited<ReturnType<typeof prisma.paymentSession.findUnique>>
    | null = null;

  if (paymentSessionIdFromBody) {
    const candidate = await prisma.paymentSession.findUnique({
      where: { id: paymentSessionIdFromBody },
    });
    if (
      candidate &&
      candidate.userId === userId &&
      candidate.amount >= PAYMENT_AMOUNT &&
      candidate.purpose !== 'VERSION_COMPARISON' &&
      (candidate.status === 'PAID_PENDING_ANALYSIS' ||
        candidate.status === 'FAILED_RECOVERABLE')
    ) {
      activePaymentSession = candidate;
    }
  }

  // ── 2. Otherwise evaluate PaymentSession / x402 state ─────────────────────
  if (!activePaymentSession) {
    if (!xPayment) {
      const sessionState = await initiateOrReusePaymentSession({
        userId,
        workspaceId,
        purpose,
        requestHash,
        amount: PAYMENT_AMOUNT,
      });

      if (sessionState.state === 'ALREADY_COMPLETED' && sessionState.session.reportId) {
        const existingReport = await prisma.contractReport.findUnique({
          where: { id: sessionState.session.reportId },
          include: { receipt: true },
        });
        if (existingReport) {
          return NextResponse.json({
            alreadyPaid: true,
            reopened: true,
            reportId: existingReport.id,
            workspaceId: existingReport.workspaceId,
            versionId: existingReport.versionId,
            analysis: JSON.parse(existingReport.analysisJson),
          });
        }
      }

      if (sessionState.state === 'PAID_RECOVERABLE') {
        activePaymentSession = sessionState.session;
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
      // Parse X-PAYMENT proof header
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
        expectedAmount: PAYMENT_AMOUNT,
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

  // Ensure a fallback PaymentSession record exists if external x402 caller bypassed challenge lookup
  const txId =
    activePaymentSession?.txId ||
    (xPayment ? (JSON.parse(xPayment).txId as string) : 'recovered');
  const nonce =
    activePaymentSession?.nonce ||
    (xPayment ? (JSON.parse(xPayment).nonce as string) : 'recovered');
  const fromAddr = activePaymentSession?.fromAddr || '';

  // ── 3. Execute Gemini 4 Hydrogen Analysis (Recoverable on error) ──────────
  let analysis: FullAnalysisPayload;
  try {
    if (context.contractType === 'TENDER') {
      analysis = await analyzeTenderDocument(
        text,
        context,
        completeness,
        businessProfile
      );
    } else {
      analysis = await analyzeContractComprehensive(text, context, completeness);
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'AI analysis error';
    if (activePaymentSession) {
      await failPaymentSessionRecoverable(activePaymentSession.id, errMsg);
    }
    return NextResponse.json(
      {
        error: `AI analysis failed after payment verification: ${errMsg}`,
        recoverable: Boolean(activePaymentSession),
        paymentSessionId: activePaymentSession?.id ?? null,
      },
      { status: 502 }
    );
  }

  // ── 4. Persist Workspace, Version, Report, Receipt, Obligations & Tender ──
  const retainRawText = retentionMode !== 'EPHEMERAL';
  const storedText = retainRawText ? text : '';

  const result = await prisma.$transaction(async tx => {
    let targetWorkspaceId = workspaceId;

    if (!targetWorkspaceId) {
      const ws = await tx.contractWorkspace.create({
        data: {
          userId,
          title: contractName,
          contractType: context.contractType,
          lifecycleStage:
            context.contractType === 'TENDER' ? 'TENDER_REVIEW' : 'UNDER_REVIEW',
          documentForm: context.documentForm,
          partiesJson: JSON.stringify(context.parties),
          userPartyName: context.userPartyName,
          userRole: context.userRole,
          governingLaw: context.governingLaw,
          jurisdiction: context.jurisdiction,
          purpose: context.purpose,
          userConcerns: context.userConcerns || null,
          tenderProfileJson: businessProfile
            ? JSON.stringify(businessProfile)
            : null,
          retentionMode,
        },
      });
      targetWorkspaceId = ws.id;
    } else {
      await tx.contractWorkspace.update({
        where: { id: targetWorkspaceId },
        data: {
          contractType: context.contractType,
          documentForm: context.documentForm,
          partiesJson: JSON.stringify(context.parties),
          userPartyName: context.userPartyName,
          userRole: context.userRole,
          governingLaw: context.governingLaw,
          jurisdiction: context.jurisdiction,
          purpose: context.purpose,
          userConcerns: context.userConcerns || null,
          retentionMode,
          ...(businessProfile
            ? { tenderProfileJson: JSON.stringify(businessProfile) }
            : {}),
        },
      });
    }

    const existingVersionCount = await tx.contractVersion.count({
      where: { workspaceId: targetWorkspaceId },
    });

    const version = await tx.contractVersion.create({
      data: {
        workspaceId: targetWorkspaceId,
        versionNumber: existingVersionCount + 1,
        versionLabel:
          existingVersionCount === 0
            ? versionLabel
            : `v${existingVersionCount + 1} — ${versionLabel}`,
        documentKind,
        fileName: fileName || null,
        contractText: storedText,
        textRetained: retainRawText,
        wasRedacted,
        contentHash,
        completenessJson: JSON.stringify(completeness),
        supportingDocsJson:
          supportingDocs.length > 0 ? JSON.stringify(supportingDocs) : null,
      },
    });

    // Avoid unique receipt constraint crash if retrying an already-receipted nonce
    const existingReceipt = await tx.paymentReceipt.findFirst({
      where: { txId, nonce },
    });

    const report = await tx.contractReport.create({
      data: {
        userId,
        workspaceId: targetWorkspaceId,
        versionId: version.id,
        contractName,
        contractText: storedText,
        riskScore: analysis.assessment.explainableScore ?? 0,
        analysisJson: JSON.stringify(analysis),
        schemaVersion: 2,
        reportType: analysis.reportType,
        overallVerdict: analysis.assessment.overallRecommendation,
        confidenceLevel: analysis.assessment.analysisConfidence,
        contextJson: JSON.stringify(context),
        textRetained: retainRawText,
        ...(existingReceipt
          ? {}
          : {
              receipt: {
                create: {
                  txId,
                  nonce,
                  amount: activePaymentSession?.amount ?? PAYMENT_AMOUNT,
                  asset: 'ALGO',
                  network: ALGO_NETWORK,
                  fromAddr,
                  toAddr: PAYMENT_RECEIVER,
                },
              },
            }),
      },
      include: { receipt: true },
    });

    if (analysis.obligations.length > 0) {
      await tx.workspaceObligation.createMany({
        data: analysis.obligations.map(o => ({
          workspaceId: targetWorkspaceId!,
          versionId: version.id,
          reportId: report.id,
          title: o.title,
          description: o.description,
          category: o.category,
          responsibleParty: o.responsibleParty,
          isUserObligation: o.isUserObligation,
          clauseReference: o.clauseReference,
          dueType: o.dueType,
          dueDate: o.dueDateISO ? new Date(o.dueDateISO) : null,
          dueDateText: o.dueDateText,
          triggerEvent: o.triggerEvent || null,
          recurrenceRule: o.recurrenceRule || null,
          consequences: o.consequences,
          status: 'EXTRACTED',
        })),
      });
    }

    if (analysis.tenderAnalysis?.submissionChecklist?.length) {
      const reqs = analysis.tenderAnalysis.requirements || [];
      await tx.tenderChecklistItem.createMany({
        data: analysis.tenderAnalysis.submissionChecklist.map((item, idx) => {
          const matchedReq = reqs[idx];
          return {
            workspaceId: targetWorkspaceId!,
            reportId: report.id,
            category: item.category,
            requirementTitle: item.title,
            description: item.description,
            clauseReference: item.clauseReference,
            isMandatory: item.isMandatory,
            matchStatus: matchedReq?.matchStatus || 'VERIFICATION_REQUIRED',
            matchReason: matchedReq?.matchRationale || null,
            isCompleted: false,
          };
        }),
      });
    }

    return {
      workspaceId: targetWorkspaceId,
      versionId: version.id,
      reportId: report.id,
    };
  });

  if (activePaymentSession) {
    await completePaymentSession(activePaymentSession.id, {
      reportId: result.reportId,
      workspaceId: result.workspaceId,
      versionId: result.versionId,
      clearPayload: !retainRawText,
    });
  }

  return NextResponse.json({
    analysis,
    reportId: result.reportId,
    workspaceId: result.workspaceId,
    versionId: result.versionId,
    textRetained: retainRawText,
  });
}

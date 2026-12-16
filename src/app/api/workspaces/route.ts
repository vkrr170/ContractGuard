import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { computeRequestHash } from '@/lib/algorand';
import { normalizeReportRecord } from '@/lib/legacy-adapter';
import {
  CONTRACT_TYPES,
  type ContractType,
  type FullAnalysisPayload,
} from '@/lib/types';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const typeFilter = searchParams.get('type') || '';
  const stageFilter = searchParams.get('stage') || '';
  const showArchived = searchParams.get('archived') === 'true';

  const [workspaces, obligations, recoverableSessions, standaloneReports] =
    await Promise.all([
      prisma.contractWorkspace.findMany({
        where: {
          userId,
          ...(showArchived ? {} : { isArchived: false }),
          ...(typeFilter ? { contractType: typeFilter } : {}),
          ...(stageFilter ? { lifecycleStage: stageFilter } : {}),
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          versions: {
            orderBy: { versionNumber: 'desc' },
            take: 2,
            select: {
              id: true,
              versionNumber: true,
              versionLabel: true,
              documentKind: true,
              createdAt: true,
              textRetained: true,
            },
          },
          reports: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              riskScore: true,
              schemaVersion: true,
              reportType: true,
              overallVerdict: true,
              confidenceLevel: true,
              analysisJson: true,
              createdAt: true,
            },
          },
          obligations: {
            where: { status: { in: ['EXTRACTED', 'CONFIRMED'] } },
            select: {
              id: true,
              title: true,
              category: true,
              dueDate: true,
              dueDateText: true,
              status: true,
              reminderDaysBefore: true,
              reminderEnabled: true,
            },
          },
          _count: {
            select: { versions: true, reports: true, comparisons: true },
          },
        },
      }),
      prisma.workspaceObligation.findMany({
        where: {
          workspace: { userId, isArchived: false },
          status: { in: ['EXTRACTED', 'CONFIRMED'] },
          dueDate: { not: null },
        },
        orderBy: { dueDate: 'asc' },
        take: 25,
        include: {
          workspace: { select: { id: true, title: true, contractType: true } },
        },
      }),
      prisma.paymentSession.findMany({
        where: {
          userId,
          status: { in: ['PAID_PENDING_ANALYSIS', 'FAILED_RECOVERABLE'] },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          purpose: true,
          txId: true,
          amount: true,
          network: true,
          errorMessage: true,
          paidAt: true,
          workspaceId: true,
        },
      }),
      prisma.contractReport.findMany({
        where: { userId, workspaceId: null, isArchived: false },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          contractName: true,
          riskScore: true,
          schemaVersion: true,
          overallVerdict: true,
          createdAt: true,
        },
      }),
    ]);

  const enriched = workspaces
    .map(ws => {
      const latestReport = ws.reports[0];
      let criticalCount = 0;
      let highCount = 0;
      let missingCount = 0;
      if (latestReport) {
        try {
          const parsed = JSON.parse(latestReport.analysisJson);
          if (latestReport.schemaVersion === 2) {
            const payload = parsed as FullAnalysisPayload;
            criticalCount = payload.assessment?.severityCounts?.critical || 0;
            highCount = payload.assessment?.severityCounts?.high || 0;
            missingCount = payload.missingProtections?.length || 0;
          } else if (Array.isArray(parsed)) {
            highCount = parsed.filter(
              (c: { severity?: string }) => c.severity === 'high'
            ).length;
          }
        } catch {}
      }

      return {
        id: ws.id,
        title: ws.title,
        contractType: ws.contractType,
        contractTypeLabel:
          CONTRACT_TYPES[ws.contractType as ContractType]?.label ||
          ws.contractType,
        lifecycleStage: ws.lifecycleStage,
        documentForm: ws.documentForm,
        userPartyName: ws.userPartyName,
        userRole: ws.userRole,
        governingLaw: ws.governingLaw,
        jurisdiction: ws.jurisdiction,
        retentionMode: ws.retentionMode,
        isArchived: ws.isArchived,
        createdAt: ws.createdAt,
        updatedAt: ws.updatedAt,
        versionCount: ws._count.versions,
        reportCount: ws._count.reports,
        comparisonCount: ws._count.comparisons,
        latestVersion: ws.versions[0] || null,
        latestReport: latestReport
          ? {
              id: latestReport.id,
              riskScore: latestReport.riskScore,
              overallVerdict: latestReport.overallVerdict,
              confidenceLevel: latestReport.confidenceLevel,
              createdAt: latestReport.createdAt,
              criticalCount,
              highCount,
              missingCount,
            }
          : null,
        openObligationCount: ws.obligations.length,
        criticalCount,
        highCount,
      };
    })
    .filter(w => {
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.contractTypeLabel.toLowerCase().includes(q) ||
        (w.userRole || '').toLowerCase().includes(q) ||
        (w.userPartyName || '').toLowerCase().includes(q)
      );
    });

  const now = Date.now();
  const upcomingDeadlines = obligations.filter(o => {
    if (!o.dueDate) return false;
    return o.dueDate.getTime() >= now - 7 * 24 * 60 * 60 * 1000;
  });

  const activeReminders = upcomingDeadlines.filter(o => {
    if (!o.dueDate || !o.reminderEnabled) return false;
    const diffDays = (o.dueDate.getTime() - now) / (24 * 60 * 60 * 1000);
    return diffDays <= (o.reminderDaysBefore || 7);
  });

  const tenderDeadlines = upcomingDeadlines.filter(
    o =>
      o.workspace.contractType === 'TENDER' ||
      o.category === 'TENDER_SUBMISSION'
  );

  const summary = {
    totalContracts: enriched.length,
    underReviewCount: enriched.filter(w =>
      ['UNDER_REVIEW', 'TENDER_REVIEW', 'ELIGIBILITY_CHECK', 'CLARIFICATION_PHASE'].includes(
        w.lifecycleStage
      )
    ).length,
    requiringActionCount: enriched.filter(
      w =>
        w.criticalCount > 0 ||
        w.latestReport?.overallVerdict === 'LEGAL_REVIEW_STRONGLY_RECOMMENDED' ||
        w.latestReport?.overallVerdict === 'SIGNIFICANT_RISKS' ||
        w.latestReport?.overallVerdict === 'NEGOTIATION_RECOMMENDED'
    ).length,
    activeCount: enriched.filter(w =>
      ['ACTIVE', 'SIGNED', 'AWARDED'].includes(w.lifecycleStage)
    ).length,
    criticalUnresolvedRisks: enriched.reduce((sum, w) => sum + w.criticalCount, 0),
    upcomingDeadlinesCount: upcomingDeadlines.length,
    recentRevisionsCount: enriched.filter(w => w.versionCount > 1).length,
  };

  return NextResponse.json({
    workspaces: enriched,
    summary,
    upcomingDeadlines,
    activeReminders,
    tenderDeadlines,
    recoverableSessions,
    standaloneLegacyReports: standaloneReports,
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const body = await req.json();

  // Optional: Promote an existing legacy v1 report into a dedicated workspace
  if (body?.legacyReportId) {
    const legacy = await prisma.contractReport.findFirst({
      where: { id: body.legacyReportId, userId },
      include: { receipt: true },
    });
    if (!legacy) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 });
    }
    if (legacy.workspaceId) {
      return NextResponse.json({ workspaceId: legacy.workspaceId });
    }

    const normalized = normalizeReportRecord(legacy);
    const created = await prisma.$transaction(async tx => {
      const ws = await tx.contractWorkspace.create({
        data: {
          userId,
          title: legacy.contractName,
          contractType: normalized.payload.context.contractType || 'GENERAL',
          lifecycleStage: 'UNDER_REVIEW',
          documentForm: normalized.payload.context.documentForm || 'DRAFT',
          userPartyName: normalized.payload.context.userPartyName,
          userRole: normalized.payload.context.userRole,
          governingLaw: normalized.payload.context.governingLaw,
          jurisdiction: normalized.payload.context.jurisdiction,
          purpose: normalized.payload.context.purpose,
        },
      });

      const ver = await tx.contractVersion.create({
        data: {
          workspaceId: ws.id,
          versionNumber: 1,
          versionLabel: 'v1 — Imported Report',
          documentKind: 'MAIN',
          contractText: legacy.contractText,
          textRetained: legacy.textRetained,
          contentHash: computeRequestHash({ text: legacy.contractText || legacy.id }),
        },
      });

      await tx.contractReport.update({
        where: { id: legacy.id },
        data: { workspaceId: ws.id, versionId: ver.id },
      });

      return ws;
    });

    return NextResponse.json({ workspaceId: created.id }, { status: 201 });
  }

  const title = (body?.title || '').trim() || 'Untitled Contract';
  const contractType = body?.contractType || 'GENERAL';
  const ws = await prisma.contractWorkspace.create({
    data: {
      userId,
      title,
      contractType,
      lifecycleStage: contractType === 'TENDER' ? 'TENDER_REVIEW' : 'DRAFT',
      documentForm: contractType === 'TENDER' ? 'TENDER_DOCUMENT' : body?.documentForm || 'DRAFT',
      userPartyName: body?.userPartyName || null,
      userRole: body?.userRole || null,
      governingLaw: body?.governingLaw || 'Not specified',
      jurisdiction: body?.jurisdiction || 'Not specified',
      purpose: body?.purpose || null,
      retentionMode: body?.retentionMode === 'EPHEMERAL' ? 'EPHEMERAL' : 'PERMANENT',
    },
  });

  return NextResponse.json({ workspace: ws, workspaceId: ws.id }, { status: 201 });
}

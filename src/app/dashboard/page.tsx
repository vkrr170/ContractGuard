import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import AppNavbar from '@/components/AppNavbar';
import DashboardClient from '@/components/DashboardClient';
import { CONTRACT_TYPES, type ContractType, type FullAnalysisPayload } from '@/lib/types';

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as { id: string }).id;

  const [user, workspaces, obligations, recoverableSessions, standaloneReports] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { algoAddress: true, name: true, email: true },
      }),
      prisma.contractWorkspace.findMany({
        where: { userId, isArchived: false },
        orderBy: { updatedAt: 'desc' },
        include: {
          versions: {
            orderBy: { versionNumber: 'desc' },
            take: 1,
            select: { id: true, versionLabel: true, createdAt: true },
          },
          reports: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              riskScore: true,
              schemaVersion: true,
              overallVerdict: true,
              confidenceLevel: true,
              analysisJson: true,
              createdAt: true,
            },
          },
          obligations: {
            where: { status: { in: ['EXTRACTED', 'CONFIRMED'] } },
            select: { id: true },
          },
          _count: { select: { versions: true, reports: true, comparisons: true } },
        },
      }),
      prisma.workspaceObligation.findMany({
        where: {
          workspace: { userId, isArchived: false },
          status: { in: ['EXTRACTED', 'CONFIRMED'] },
          dueDate: { not: null },
        },
        orderBy: { dueDate: 'asc' },
        take: 15,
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
          errorMessage: true,
          paidAt: true,
        },
      }),
      prisma.contractReport.findMany({
        where: { userId, workspaceId: null, isArchived: false },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, contractName: true, riskScore: true, createdAt: true },
      }),
    ]);

  const enrichedWorkspaces = workspaces.map(ws => {
    const latest = ws.reports[0];
    let criticalCount = 0;
    let highCount = 0;
    let missingCount = 0;
    if (latest) {
      try {
        const parsed = JSON.parse(latest.analysisJson);
        if (latest.schemaVersion === 2) {
          const payload = parsed as FullAnalysisPayload;
          criticalCount = payload.assessment?.severityCounts?.critical || 0;
          highCount = payload.assessment?.severityCounts?.high || 0;
          missingCount = payload.missingProtections?.length || 0;
        } else if (Array.isArray(parsed)) {
          highCount = parsed.filter((c: { severity?: string }) => c.severity === 'high').length;
        }
      } catch {}
    }

    return {
      id: ws.id,
      title: ws.title,
      contractType: ws.contractType,
      contractTypeLabel:
        CONTRACT_TYPES[ws.contractType as ContractType]?.label || ws.contractType,
      lifecycleStage: ws.lifecycleStage,
      userPartyName: ws.userPartyName,
      userRole: ws.userRole,
      retentionMode: ws.retentionMode,
      isArchived: ws.isArchived,
      updatedAt: ws.updatedAt.toISOString(),
      versionCount: ws._count.versions,
      reportCount: ws._count.reports,
      comparisonCount: ws._count.comparisons,
      openObligationCount: ws.obligations.length,
      criticalCount,
      highCount,
      latestVersion: ws.versions[0]
        ? {
            id: ws.versions[0].id,
            versionLabel: ws.versions[0].versionLabel,
            createdAt: ws.versions[0].createdAt.toISOString(),
          }
        : null,
      latestReport: latest
        ? {
            id: latest.id,
            riskScore: latest.riskScore,
            overallVerdict: latest.overallVerdict,
            confidenceLevel: latest.confidenceLevel,
            createdAt: latest.createdAt.toISOString(),
            criticalCount,
            highCount,
            missingCount,
          }
        : null,
    };
  });

  const upcomingDeadlines = obligations.map(o => ({
    id: o.id,
    title: o.title,
    category: o.category,
    dueDate: o.dueDate!.toISOString(),
    status: o.status,
    workspace: o.workspace,
  }));

  const initialData = {
    workspaces: enrichedWorkspaces,
    summary: {
      totalContracts: enrichedWorkspaces.length,
      underReviewCount: enrichedWorkspaces.filter(w =>
        ['UNDER_REVIEW', 'TENDER_REVIEW', 'ELIGIBILITY_CHECK', 'CLARIFICATION_PHASE'].includes(
          w.lifecycleStage
        )
      ).length,
      requiringActionCount: enrichedWorkspaces.filter(
        w =>
          w.criticalCount > 0 ||
          w.latestReport?.overallVerdict === 'LEGAL_REVIEW_STRONGLY_RECOMMENDED' ||
          w.latestReport?.overallVerdict === 'SIGNIFICANT_RISKS' ||
          w.latestReport?.overallVerdict === 'NEGOTIATION_RECOMMENDED'
      ).length,
      activeCount: enrichedWorkspaces.filter(w =>
        ['ACTIVE', 'SIGNED', 'AWARDED'].includes(w.lifecycleStage)
      ).length,
      criticalUnresolvedRisks: enrichedWorkspaces.reduce(
        (sum, w) => sum + w.criticalCount,
        0
      ),
      upcomingDeadlinesCount: upcomingDeadlines.length,
      recentRevisionsCount: enrichedWorkspaces.filter(w => w.versionCount > 1).length,
    },
    upcomingDeadlines,
    tenderDeadlines: upcomingDeadlines.filter(
      d => d.workspace.contractType === 'TENDER' || d.category === 'TENDER_SUBMISSION'
    ),
    recoverableSessions: recoverableSessions.map(s => ({
      id: s.id,
      purpose: s.purpose,
      txId: s.txId,
      amount: s.amount,
      errorMessage: s.errorMessage,
      paidAt: s.paidAt ? s.paidAt.toISOString() : null,
    })),
    standaloneLegacyReports: standaloneReports.map(r => ({
      id: r.id,
      contractName: r.contractName,
      riskScore: r.riskScore,
      createdAt: r.createdAt.toISOString(),
    })),
  };

  return (
    <div className="page">
      <AppNavbar
        userName={user?.name || user?.email}
        initialAlgoAddress={user?.algoAddress}
      />
      <main className="container section">
        <DashboardClient initialData={initialData} />
      </main>
    </div>
  );
}

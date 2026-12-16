import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import AppNavbar from '@/components/AppNavbar';
import HistoryClient from '@/components/HistoryClient';
import { normalizeReportRecord } from '@/lib/legacy-adapter';
import Link from 'next/link';

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as { id: string }).id;
  const [user, reports] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { algoAddress: true, name: true, email: true },
    }),
    prisma.contractReport.findMany({
      where: { userId, isArchived: false },
      orderBy: { createdAt: 'desc' },
      include: {
        receipt: true,
        workspace: {
          select: {
            id: true,
            title: true,
            contractType: true,
            lifecycleStage: true,
            userRole: true,
          },
        },
        version: {
          select: { id: true, versionNumber: true, versionLabel: true },
        },
      },
    }),
  ]);

  const initialReports = reports.map(r => {
    const normalized = normalizeReportRecord(r);
    return {
      id: r.id,
      contractName: r.contractName,
      riskScore: r.riskScore,
      schemaVersion: normalized.schemaVersion,
      isLegacy: normalized.isLegacy,
      reportType: normalized.payload.reportType,
      contractType: r.workspace?.contractType || normalized.payload.context.contractType,
      userRole: r.workspace?.userRole || normalized.payload.context.userRole,
      overallVerdict:
        r.overallVerdict || normalized.payload.assessment.overallRecommendation,
      overallRiskTier: normalized.payload.assessment.overallRiskTier,
      confidenceLevel:
        r.confidenceLevel || normalized.payload.assessment.analysisConfidence,
      severityCounts: normalized.payload.assessment.severityCounts,
      missingCount: normalized.payload.missingProtections.length,
      riskCount: normalized.payload.risks.length,
      textRetained: r.textRetained,
      isArchived: r.isArchived,
      createdAt: r.createdAt.toISOString(),
      workspace: r.workspace,
      version: r.version,
      receipt: r.receipt
        ? {
            txId: r.receipt.txId,
            amount: r.receipt.amount,
            asset: r.receipt.asset,
            network: r.receipt.network,
            createdAt: r.receipt.createdAt.toISOString(),
          }
        : null,
    };
  });

  return (
    <div className="page">
      <AppNavbar
        userName={user?.name || user?.email}
        initialAlgoAddress={user?.algoAddress}
      />
      <main className="container section">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.3rem' }}>
              Purchased Reports & Analysis History
            </h1>
            <p className="text-sm text-muted">
              Reopen any purchased analysis, export summaries, inspect receipts, or archive older contracts.
            </p>
          </div>
          <Link href="/workspaces/new" className="btn btn-primary">
            + New Analysis
          </Link>
        </div>

        <HistoryClient initialReports={initialReports} />
      </main>
    </div>
  );
}

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { normalizeReportRecord } from '@/lib/legacy-adapter';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const reportType = searchParams.get('type') || '';
  const showArchived = searchParams.get('archived') === 'true';

  const [reports, recoverableSessions] = await Promise.all([
    prisma.contractReport.findMany({
      where: {
        userId,
        ...(showArchived ? {} : { isArchived: false }),
        ...(reportType ? { reportType } : {}),
      },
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
          select: {
            id: true,
            versionNumber: true,
            versionLabel: true,
          },
        },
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
      },
    }),
  ]);

  const formatted = reports
    .map(r => {
      const normalized = normalizeReportRecord(r);
      return {
        id: r.id,
        contractName: r.contractName,
        riskScore: r.riskScore,
        schemaVersion: normalized.schemaVersion,
        isLegacy: normalized.isLegacy,
        reportType: normalized.payload.reportType,
        contractType:
          r.workspace?.contractType || normalized.payload.context.contractType,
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
        createdAt: r.createdAt,
        workspace: r.workspace,
        version: r.version,
        receipt: r.receipt,
      };
    })
    .filter(item => {
      if (!q) return true;
      return (
        item.contractName.toLowerCase().includes(q) ||
        (item.workspace?.title || '').toLowerCase().includes(q) ||
        (item.userRole || '').toLowerCase().includes(q) ||
        (item.contractType || '').toLowerCase().includes(q)
      );
    });

  return NextResponse.json({ reports: formatted, recoverableSessions });
}

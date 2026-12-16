import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  const started = Date.now();
  try {
    await Promise.all([
      prisma.user.findFirst({ select: { id: true, businessProfileJson: true, privacyPrefsJson: true } }),
      prisma.contractReport.findFirst({
        select: {
          id: true,
          workspaceId: true,
          versionId: true,
          schemaVersion: true,
          reportType: true,
          overallVerdict: true,
          confidenceLevel: true,
          textRetained: true,
          isArchived: true,
        },
      }),
      prisma.contractWorkspace.findFirst({ select: { id: true } }),
      prisma.contractVersion.findFirst({ select: { id: true } }),
      prisma.contractComparison.findFirst({ select: { id: true } }),
      prisma.negotiationPackage.findFirst({ select: { id: true } }),
      prisma.workspaceObligation.findFirst({ select: { id: true } }),
      prisma.tenderChecklistItem.findFirst({ select: { id: true } }),
      prisma.workspaceChatMessage.findFirst({ select: { id: true } }),
      prisma.paymentSession.findFirst({ select: { id: true } }),
      prisma.paymentReceipt.findFirst({ select: { id: true } }),
    ]);

    return NextResponse.json({
      ok: true,
      schemaSynchronized: true,
      modelsVerified: 11,
      latencyMs: Date.now() - started,
    });
  } catch (err: unknown) {
    const anyErr = err as { code?: string; message?: string };
    return NextResponse.json(
      {
        ok: false,
        schemaSynchronized: false,
        errorCode: anyErr?.code || 'DB_ERROR',
        message: anyErr?.message || 'Database schema check failed',
      },
      { status: 500 }
    );
  }
}

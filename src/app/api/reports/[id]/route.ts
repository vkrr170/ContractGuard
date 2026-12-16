import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { normalizeReportRecord } from '@/lib/legacy-adapter';

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const { id } = await ctx.params;

  const report = await prisma.contractReport.findFirst({
    where: { id, userId },
    include: {
      receipt: true,
      workspace: {
        select: { id: true, title: true, contractType: true, lifecycleStage: true },
      },
      version: {
        select: { id: true, versionNumber: true, versionLabel: true },
      },
    },
  });

  if (!report) {
    return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  }

  return NextResponse.json({
    report: normalizeReportRecord(report),
    workspace: report.workspace,
    version: report.version,
  });
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const { id } = await ctx.params;
  const body = await req.json();

  const existing = await prisma.contractReport.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  }

  const updated = await prisma.contractReport.update({
    where: { id },
    data: {
      ...(typeof body.isArchived === 'boolean' ? { isArchived: body.isArchived } : {}),
      ...(body.purgeRawText ? { contractText: '', textRetained: false } : {}),
    },
  });

  return NextResponse.json({ report: updated });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const { id } = await ctx.params;

  const existing = await prisma.contractReport.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  }

  await prisma.contractReport.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}

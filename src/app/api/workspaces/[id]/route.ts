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

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    include: {
      versions: {
        orderBy: { versionNumber: 'asc' },
      },
      reports: {
        orderBy: { createdAt: 'desc' },
        include: { receipt: true },
      },
      comparisons: {
        orderBy: { createdAt: 'desc' },
        include: {
          baseVersion: { select: { id: true, versionNumber: true, versionLabel: true } },
          revisedVersion: { select: { id: true, versionNumber: true, versionLabel: true } },
        },
      },
      negotiations: {
        orderBy: { createdAt: 'desc' },
      },
      obligations: {
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      },
      tenderChecklist: {
        orderBy: { createdAt: 'asc' },
      },
      chatMessages: {
        orderBy: { createdAt: 'asc' },
      },
      paymentSessions: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          purpose: true,
          amount: true,
          asset: true,
          network: true,
          txId: true,
          status: true,
          errorMessage: true,
          paidAt: true,
          completedAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const normalizedReports = workspace.reports.map(r => normalizeReportRecord(r));

  return NextResponse.json({
    workspace: {
      ...workspace,
      parties: workspace.partiesJson ? JSON.parse(workspace.partiesJson) : [],
      tenderProfile: workspace.tenderProfileJson
        ? JSON.parse(workspace.tenderProfileJson)
        : null,
      reports: normalizedReports,
    },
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

  const existing = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();

  if (body?.action === 'PURGE_RAW_TEXT') {
    await prisma.$transaction([
      prisma.contractVersion.updateMany({
        where: { workspaceId: id },
        data: { contractText: '', textRetained: false },
      }),
      prisma.contractReport.updateMany({
        where: { workspaceId: id },
        data: { contractText: '', textRetained: false },
      }),
      prisma.contractWorkspace.update({
        where: { id },
        data: { retentionMode: 'EPHEMERAL' },
      }),
    ]);

    return NextResponse.json({ success: true, purged: true });
  }

  const updated = await prisma.contractWorkspace.update({
    where: { id },
    data: {
      ...(typeof body.title === 'string' && body.title.trim()
        ? { title: body.title.trim() }
        : {}),
      ...(typeof body.lifecycleStage === 'string'
        ? { lifecycleStage: body.lifecycleStage }
        : {}),
      ...(typeof body.isArchived === 'boolean'
        ? { isArchived: body.isArchived }
        : {}),
      ...(typeof body.userConcerns === 'string'
        ? { userConcerns: body.userConcerns }
        : {}),
      ...(typeof body.retentionMode === 'string'
        ? { retentionMode: body.retentionMode }
        : {}),
      ...(typeof body.governingLaw === 'string'
        ? { governingLaw: body.governingLaw }
        : {}),
      ...(typeof body.jurisdiction === 'string'
        ? { jurisdiction: body.jurisdiction }
        : {}),
    },
  });

  return NextResponse.json({ workspace: updated });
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

  const existing = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  // Delete child reports explicitly (ContractReport.workspaceId is SetNull so we delete reports inside this workspace cleanly)
  await prisma.$transaction([
    prisma.contractReport.deleteMany({ where: { workspaceId: id, userId } }),
    prisma.contractWorkspace.delete({ where: { id } }),
  ]);

  return NextResponse.json({ success: true, deleted: true });
}

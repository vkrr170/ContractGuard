import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { evaluateTenderEligibilityWithProfile } from '@/lib/ai';
import { normalizeReportRecord } from '@/lib/legacy-adapter';
import type { BusinessProfile } from '@/lib/types';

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

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    include: {
      reports: { orderBy: { createdAt: 'desc' }, take: 3 },
      tenderChecklist: true,
    },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  const businessProfile = body?.businessProfile as BusinessProfile | undefined;
  if (!businessProfile || !businessProfile.entityName) {
    return NextResponse.json(
      { error: 'Business profile entityName is required.' },
      { status: 400 }
    );
  }

  await prisma.contractWorkspace.update({
    where: { id },
    data: { tenderProfileJson: JSON.stringify(businessProfile) },
  });

  if (body?.saveAsDefault) {
    await prisma.user.update({
      where: { id: userId },
      data: { businessProfileJson: JSON.stringify(businessProfile) },
    });
  }

  const latestReport = workspace.reports[0];
  if (!latestReport) {
    return NextResponse.json({ savedProfile: true });
  }

  const normalized = normalizeReportRecord(latestReport);
  if (!normalized.payload.tenderAnalysis) {
    return NextResponse.json({ savedProfile: true });
  }

  const evalResult = await evaluateTenderEligibilityWithProfile(
    normalized.payload.tenderAnalysis,
    businessProfile
  );

  const evalMap = new Map(
    evalResult.evaluations.map(e => [e.requirementId, e])
  );

  const updatedRequirements = normalized.payload.tenderAnalysis.requirements.map(
    reqItem => {
      const match = evalMap.get(reqItem.id);
      return match
        ? {
            ...reqItem,
            matchStatus: match.matchStatus,
            matchRationale: match.matchRationale,
          }
        : reqItem;
    }
  );

  const updatedPayload = {
    ...normalized.payload,
    tenderAnalysis: {
      ...normalized.payload.tenderAnalysis,
      overallEligibility: evalResult.overallEligibility,
      eligibilitySummary: evalResult.eligibilitySummary,
      requirements: updatedRequirements,
    },
  };

  await prisma.contractReport.update({
    where: { id: latestReport.id },
    data: { analysisJson: JSON.stringify(updatedPayload) },
  });

  // Update matching checklist rows if present
  for (const item of workspace.tenderChecklist) {
    const matched = updatedRequirements.find(
      r =>
        r.title.toLowerCase() === item.requirementTitle.toLowerCase() ||
        (r.clauseReference && r.clauseReference === item.clauseReference)
    );
    if (matched) {
      await prisma.tenderChecklistItem.update({
        where: { id: item.id },
        data: {
          matchStatus: matched.matchStatus,
          matchReason: matched.matchRationale,
        },
      });
    }
  }

  return NextResponse.json({
    tenderAnalysis: updatedPayload.tenderAnalysis,
    businessProfile,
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

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  if (!body?.itemId) {
    return NextResponse.json({ error: 'itemId is required' }, { status: 400 });
  }

  const updated = await prisma.tenderChecklistItem.update({
    where: { id: body.itemId },
    data: {
      ...(typeof body.isCompleted === 'boolean'
        ? { isCompleted: body.isCompleted }
        : {}),
      ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
      ...(typeof body.matchStatus === 'string'
        ? { matchStatus: body.matchStatus }
        : {}),
    },
  });

  return NextResponse.json({ item: updated });
}

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { generateNegotiationAssistantOutput } from '@/lib/ai';
import { normalizeReportRecord } from '@/lib/legacy-adapter';
import { buildNegotiationPackageMarkdown } from '@/lib/exporters';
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

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    include: { reports: { orderBy: { createdAt: 'desc' }, take: 5 } },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  const selectedRiskIds: string[] = Array.isArray(body?.riskIds) ? body.riskIds : [];
  const selectedMissingIds: string[] = Array.isArray(body?.missingIds)
    ? body.missingIds
    : [];

  if (selectedRiskIds.length === 0 && selectedMissingIds.length === 0) {
    return NextResponse.json(
      { error: 'Select at least one risk clause or missing protection to draft a negotiation package.' },
      { status: 400 }
    );
  }

  const targetReportRaw =
    workspace.reports.find(r => r.id === body?.reportId) || workspace.reports[0];
  if (!targetReportRaw) {
    return NextResponse.json(
      { error: 'No analysis report available in this workspace yet.' },
      { status: 400 }
    );
  }

  const normalized = normalizeReportRecord(targetReportRaw);
  const selectedRisks = normalized.payload.risks.filter(r =>
    selectedRiskIds.includes(r.id)
  );
  const selectedMissing = normalized.payload.missingProtections.filter(m =>
    selectedMissingIds.includes(m.id)
  );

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

  const generated = await generateNegotiationAssistantOutput({
    context,
    selectedRisks,
    selectedMissing,
  });

  const defaultMarkdown = buildNegotiationPackageMarkdown(
    {
      title: workspace.title,
      contractType: workspace.contractType,
      lifecycleStage: workspace.lifecycleStage,
      userPartyName: workspace.userPartyName,
      userRole: workspace.userRole,
    },
    generated
  );

  const saved = await prisma.negotiationPackage.create({
    data: {
      workspaceId: id,
      reportId: targetReportRaw.id,
      title: generated.title,
      selectedRiskIdsJson: JSON.stringify({
        riskIds: selectedRiskIds,
        missingIds: selectedMissingIds,
      }),
      packageJson: JSON.stringify(generated),
      editedMarkdown: defaultMarkdown,
    },
  });

  return NextResponse.json({
    negotiationPackage: saved,
    parsed: generated,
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

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  if (!body?.packageId) {
    return NextResponse.json({ error: 'packageId required' }, { status: 400 });
  }

  const updated = await prisma.negotiationPackage.update({
    where: { id: body.packageId },
    data: {
      ...(typeof body.editedMarkdown === 'string'
        ? { editedMarkdown: body.editedMarkdown }
        : {}),
      ...(typeof body.title === 'string' && body.title.trim()
        ? { title: body.title.trim() }
        : {}),
    },
  });

  return NextResponse.json({ negotiationPackage: updated });
}

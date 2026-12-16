import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { askWorkspaceAssistant } from '@/lib/ai';
import type { ContractContextInput, ContractType, DocumentForm } from '@/lib/types';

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
    include: { chatMessages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  return NextResponse.json({ messages: workspace.chatMessages });
}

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
      versions: { orderBy: { versionNumber: 'desc' } },
      chatMessages: { orderBy: { createdAt: 'asc' }, take: 20 },
    },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  const question: string = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question) {
    return NextResponse.json({ error: 'Question is required' }, { status: 400 });
  }

  const targetVersion =
    workspace.versions.find(v => v.id === body?.versionId) || workspace.versions[0];

  if (!targetVersion || !targetVersion.contractText) {
    return NextResponse.json(
      {
        error:
          'Contract text is unavailable (either no version exists or raw text was purged under Ephemeral Privacy Mode).',
      },
      { status: 422 }
    );
  }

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

  const userMsg = await prisma.workspaceChatMessage.create({
    data: {
      workspaceId: id,
      versionId: targetVersion.id,
      role: 'user',
      content: question,
    },
  });

  const aiAnswer = await askWorkspaceAssistant({
    context,
    versionLabel: targetVersion.versionLabel,
    contractText: targetVersion.contractText,
    history: workspace.chatMessages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
    question,
  });

  const assistantMsg = await prisma.workspaceChatMessage.create({
    data: {
      workspaceId: id,
      versionId: targetVersion.id,
      role: 'assistant',
      content: aiAnswer.answer,
      citationsJson: JSON.stringify(aiAnswer),
    },
  });

  return NextResponse.json({
    userMessage: userMsg,
    assistantMessage: assistantMsg,
    structuredAnswer: aiAnswer,
  });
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

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  await prisma.workspaceChatMessage.deleteMany({ where: { workspaceId: id } });
  return NextResponse.json({ cleared: true });
}

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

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
    include: { obligations: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] } },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  return NextResponse.json({ obligations: workspace.obligations });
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
    select: { id: true, userRole: true },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  if (!body?.title || !body?.description) {
    return NextResponse.json(
      { error: 'Title and description are required' },
      { status: 400 }
    );
  }

  const obligation = await prisma.workspaceObligation.create({
    data: {
      workspaceId: id,
      title: body.title,
      description: body.description,
      category: body.category || 'OTHER',
      responsibleParty: body.responsibleParty || workspace.userRole || 'User',
      isUserObligation: body.isUserObligation ?? true,
      clauseReference: body.clauseReference || 'User added',
      dueType: body.dueDate ? 'SPECIFIC_DATE' : body.dueType || 'RELATIVE_EVENT',
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      dueDateText: body.dueDateText || (body.dueDate ? body.dueDate : 'Not specified'),
      triggerEvent: body.triggerEvent || null,
      recurrenceRule: body.recurrenceRule || null,
      consequences: body.consequences || null,
      status: 'CONFIRMED',
      reminderDaysBefore: Number(body.reminderDaysBefore ?? 7),
      reminderEnabled: body.reminderEnabled ?? true,
    },
  });

  return NextResponse.json({ obligation }, { status: 201 });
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
  if (!body?.obligationId) {
    return NextResponse.json({ error: 'obligationId is required' }, { status: 400 });
  }

  const updated = await prisma.workspaceObligation.update({
    where: { id: body.obligationId },
    data: {
      ...(typeof body.title === 'string' ? { title: body.title } : {}),
      ...(typeof body.description === 'string' ? { description: body.description } : {}),
      ...(typeof body.status === 'string' ? { status: body.status } : {}),
      ...(typeof body.dueType === 'string' ? { dueType: body.dueType } : {}),
      ...(body.dueDate !== undefined
        ? {
            dueDate: body.dueDate ? new Date(body.dueDate) : null,
            ...(body.dueDate ? { dueType: 'SPECIFIC_DATE' } : {}),
          }
        : {}),
      ...(typeof body.dueDateText === 'string' ? { dueDateText: body.dueDateText } : {}),
      ...(typeof body.triggerEvent === 'string' ? { triggerEvent: body.triggerEvent } : {}),
      ...(typeof body.reminderDaysBefore === 'number'
        ? { reminderDaysBefore: body.reminderDaysBefore }
        : {}),
      ...(typeof body.reminderEnabled === 'boolean'
        ? { reminderEnabled: body.reminderEnabled }
        : {}),
    },
  });

  return NextResponse.json({ obligation: updated });
}

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const { id } = await ctx.params;
  const { searchParams } = new URL(req.url);
  const obligationId = searchParams.get('obligationId');

  const workspace = await prisma.contractWorkspace.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!workspace || !obligationId) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  await prisma.workspaceObligation.delete({ where: { id: obligationId } });
  return NextResponse.json({ deleted: true });
}

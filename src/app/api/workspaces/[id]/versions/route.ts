import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { computeRequestHash } from '@/lib/algorand';
import { inspectDocumentCompleteness } from '@/lib/document-inspector';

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
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!workspace) {
    return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
  }

  const body = await req.json();
  const text: string = typeof body?.text === 'string' ? body.text.trim() : '';
  const documentKind: string = body?.documentKind || 'REVISION';
  const fileName: string | undefined = body?.fileName || undefined;
  const wasRedacted = Boolean(body?.wasRedacted);
  const attachToBaseVersionId: string | undefined = body?.attachToBaseVersionId;

  if (!text || text.length < 30) {
    return NextResponse.json(
      { error: 'Document text is too short (minimum 30 characters).' },
      { status: 400 }
    );
  }

  let effectiveText = text;
  if (attachToBaseVersionId && ['ANNEXURE', 'CORRIGENDUM', 'CLARIFICATION'].includes(documentKind)) {
    const base = await prisma.contractVersion.findFirst({
      where: { id: attachToBaseVersionId, workspaceId: id },
    });
    if (base?.contractText) {
      effectiveText = `${base.contractText}\n\n=== [${documentKind}: ${fileName || 'Supporting Document'}] ===\n${text}`;
    }
  }

  const completeness =
    body?.completeness?.status
      ? body.completeness
      : inspectDocumentCompleteness(effectiveText);

  const nextNum = (workspace.versions[0]?.versionNumber || 0) + 1;
  const defaultLabel =
    documentKind === 'CORRIGENDUM'
      ? `v${nextNum} — Corrigendum / Addendum`
      : documentKind === 'ANNEXURE'
        ? `v${nextNum} — With Supporting Annexure`
        : documentKind === 'CLARIFICATION'
          ? `v${nextNum} — Clarification Update`
          : `v${nextNum} — Revised Draft`;

  const versionLabel =
    typeof body?.versionLabel === 'string' && body.versionLabel.trim()
      ? body.versionLabel.trim()
      : defaultLabel;

  const retainRawText = workspace.retentionMode !== 'EPHEMERAL';

  const version = await prisma.contractVersion.create({
    data: {
      workspaceId: id,
      versionNumber: nextNum,
      versionLabel,
      documentKind,
      fileName: fileName || null,
      contractText: retainRawText ? effectiveText : '',
      textRetained: retainRawText,
      wasRedacted,
      contentHash: computeRequestHash({ text: effectiveText }),
      completenessJson: JSON.stringify(completeness),
    },
  });

  await prisma.contractWorkspace.update({
    where: { id },
    data: { updatedAt: new Date() },
  });

  return NextResponse.json({ version, completeness }, { status: 201 });
}

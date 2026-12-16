import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { notFound, redirect } from 'next/navigation';
import AppNavbar from '@/components/AppNavbar';
import WorkspaceShell, { type WorkspaceFullDTO } from '@/components/workspace/WorkspaceShell';
import { normalizeReportRecord } from '@/lib/legacy-adapter';

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  const [user, workspace] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { algoAddress: true, name: true, email: true, businessProfileJson: true },
    }),
    prisma.contractWorkspace.findFirst({
      where: { id, userId },
      include: {
        versions: { orderBy: { versionNumber: 'asc' } },
        reports: { orderBy: { createdAt: 'desc' }, include: { receipt: true } },
        comparisons: {
          orderBy: { createdAt: 'desc' },
          include: {
            baseVersion: { select: { id: true, versionNumber: true, versionLabel: true } },
            revisedVersion: { select: { id: true, versionNumber: true, versionLabel: true } },
          },
        },
        negotiations: { orderBy: { createdAt: 'desc' } },
        obligations: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
        tenderChecklist: { orderBy: { createdAt: 'asc' } },
        chatMessages: { orderBy: { createdAt: 'asc' } },
        paymentSessions: { orderBy: { createdAt: 'desc' } },
      },
    }),
  ]);

  if (!workspace) notFound();

  const dto: WorkspaceFullDTO = {
    id: workspace.id,
    title: workspace.title,
    contractType: workspace.contractType,
    lifecycleStage: workspace.lifecycleStage,
    documentForm: workspace.documentForm,
    userPartyName: workspace.userPartyName,
    userRole: workspace.userRole,
    governingLaw: workspace.governingLaw,
    jurisdiction: workspace.jurisdiction,
    purpose: workspace.purpose,
    userConcerns: workspace.userConcerns,
    retentionMode: workspace.retentionMode,
    isArchived: workspace.isArchived,
    tenderProfile: workspace.tenderProfileJson
      ? JSON.parse(workspace.tenderProfileJson)
      : user?.businessProfileJson
        ? JSON.parse(user.businessProfileJson)
        : null,
    versions: workspace.versions.map(v => ({
      id: v.id,
      versionNumber: v.versionNumber,
      versionLabel: v.versionLabel,
      documentKind: v.documentKind,
      fileName: v.fileName,
      contractText: v.contractText,
      textRetained: v.textRetained,
      wasRedacted: v.wasRedacted,
      createdAt: v.createdAt.toISOString(),
    })),
    reports: workspace.reports.map(r => normalizeReportRecord(r)),
    comparisons: workspace.comparisons.map(c => ({
      id: c.id,
      baseVersionId: c.baseVersionId,
      revisedVersionId: c.revisedVersionId,
      summaryVerdict: c.summaryVerdict,
      comparisonJson: c.comparisonJson,
      createdAt: c.createdAt.toISOString(),
      baseVersion: c.baseVersion,
      revisedVersion: c.revisedVersion,
    })),
    negotiations: workspace.negotiations.map(n => ({
      id: n.id,
      title: n.title,
      packageJson: n.packageJson,
      editedMarkdown: n.editedMarkdown,
      createdAt: n.createdAt.toISOString(),
    })),
    obligations: workspace.obligations.map(o => ({
      id: o.id,
      title: o.title,
      description: o.description,
      category: o.category,
      responsibleParty: o.responsibleParty,
      isUserObligation: o.isUserObligation,
      clauseReference: o.clauseReference,
      dueType: o.dueType,
      dueDate: o.dueDate ? o.dueDate.toISOString() : null,
      dueDateText: o.dueDateText,
      triggerEvent: o.triggerEvent,
      recurrenceRule: o.recurrenceRule,
      consequences: o.consequences,
      status: o.status,
      reminderDaysBefore: o.reminderDaysBefore,
      reminderEnabled: o.reminderEnabled,
    })),
    tenderChecklist: workspace.tenderChecklist.map(t => ({
      id: t.id,
      category: t.category,
      requirementTitle: t.requirementTitle,
      description: t.description,
      clauseReference: t.clauseReference,
      isMandatory: t.isMandatory,
      matchStatus: t.matchStatus,
      matchReason: t.matchReason,
      isCompleted: t.isCompleted,
      notes: t.notes,
    })),
    chatMessages: workspace.chatMessages.map(m => ({
      id: m.id,
      versionId: m.versionId,
      role: m.role,
      content: m.content,
      citationsJson: m.citationsJson,
      createdAt: m.createdAt.toISOString(),
    })),
    paymentSessions: workspace.paymentSessions.map(ps => ({
      id: ps.id,
      purpose: ps.purpose,
      amount: ps.amount,
      asset: ps.asset,
      network: ps.network,
      txId: ps.txId,
      status: ps.status,
      errorMessage: ps.errorMessage,
      paidAt: ps.paidAt ? ps.paidAt.toISOString() : null,
      createdAt: ps.createdAt.toISOString(),
    })),
  };

  return (
    <div className="page">
      <AppNavbar
        userName={user?.name || user?.email}
        initialAlgoAddress={user?.algoAddress}
      />
      <main className="container section">
        <WorkspaceShell
          initialWorkspace={dto}
          initialAlgoAddress={user?.algoAddress || ''}
        />
      </main>
    </div>
  );
}

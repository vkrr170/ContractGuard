import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { notFound, redirect } from 'next/navigation';
import AppNavbar from '@/components/AppNavbar';
import ReportViewerClient from '@/components/ReportViewerClient';
import { normalizeReportRecord } from '@/lib/legacy-adapter';

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  const [user, report] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { algoAddress: true, name: true, email: true },
    }),
    prisma.contractReport.findFirst({
      where: { id, userId },
      include: { receipt: true },
    }),
  ]);

  if (!report) notFound();

  const normalized = normalizeReportRecord(report);

  return (
    <div className="page">
      <AppNavbar
        userName={user?.name || user?.email}
        initialAlgoAddress={user?.algoAddress}
      />
      <main className="container section">
        <ReportViewerClient report={normalized} />
      </main>
    </div>
  );
}

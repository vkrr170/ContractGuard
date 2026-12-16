import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import AppNavbar from '@/components/AppNavbar';
import ContractAnalyzer from '@/components/ContractAnalyzer';
import type { BusinessProfile, RetentionMode } from '@/lib/types';

export default async function NewWorkspacePage() {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as { id: string }).id;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      algoAddress: true,
      name: true,
      email: true,
      businessProfileJson: true,
      privacyPrefsJson: true,
    },
  });

  const businessProfile: BusinessProfile | null = user?.businessProfileJson
    ? JSON.parse(user.businessProfileJson)
    : null;
  const privacyPrefs = user?.privacyPrefsJson
    ? JSON.parse(user.privacyPrefsJson)
    : { defaultRetentionMode: 'PERMANENT' };

  return (
    <div className="page">
      <AppNavbar
        userName={user?.name || user?.email}
        initialAlgoAddress={user?.algoAddress}
      />
      <main className="container section">
        <div className="mb-6">
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.35rem' }}>
            New Contract or Tender Assessment
          </h1>
          <p className="text-sm text-muted">
            Inspect completeness, optionally redact sensitive fields locally, confirm who you represent, and pay only when ready.
          </p>
        </div>

        <ContractAnalyzer
          initialAlgoAddress={user?.algoAddress || ''}
          defaultRetentionMode={
            (privacyPrefs?.defaultRetentionMode as RetentionMode) || 'PERMANENT'
          }
          defaultBusinessProfile={businessProfile}
        />
      </main>
    </div>
  );
}

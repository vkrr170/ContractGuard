import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import AppNavbar from '@/components/AppNavbar';
import PrivacyProfileClient from '@/components/PrivacyProfileClient';
import type { BusinessProfile, RetentionMode } from '@/lib/types';

export default async function PrivacyPage() {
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

  const privacyPrefs = user?.privacyPrefsJson
    ? JSON.parse(user.privacyPrefsJson)
    : { defaultRetentionMode: 'PERMANENT', defaultReminderDays: 7 };
  const businessProfile: BusinessProfile | null = user?.businessProfileJson
    ? JSON.parse(user.businessProfileJson)
    : null;

  return (
    <div className="page">
      <AppNavbar
        userName={user?.name || user?.email}
        initialAlgoAddress={user?.algoAddress}
      />
      <main className="container section">
        <div className="mb-6">
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.3rem' }}>
            Privacy, Confidentiality & Profile
          </h1>
          <p className="text-sm text-muted">
            Manage data retention, browser-side redaction defaults, tender qualification profile, and deletion controls.
          </p>
        </div>

        <PrivacyProfileClient
          initialRetentionMode={
            (privacyPrefs?.defaultRetentionMode as RetentionMode) || 'PERMANENT'
          }
          initialReminderDays={Number(privacyPrefs?.defaultReminderDays ?? 7)}
          initialBusinessProfile={businessProfile}
        />
      </main>
    </div>
  );
}

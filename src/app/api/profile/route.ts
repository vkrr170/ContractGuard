import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      algoAddress: true,
      businessProfileJson: true,
      privacyPrefsJson: true,
      createdAt: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  return NextResponse.json({
    profile: {
      ...user,
      businessProfile: user.businessProfileJson
        ? JSON.parse(user.businessProfileJson)
        : null,
      privacyPrefs: user.privacyPrefsJson
        ? JSON.parse(user.privacyPrefsJson)
        : { defaultRetentionMode: 'PERMANENT', defaultReminderDays: 7 },
    },
  });
}

export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const body = await req.json();

  await prisma.user.update({
    where: { id: userId },
    data: {
      ...(body.businessProfile !== undefined
        ? {
            businessProfileJson: body.businessProfile
              ? JSON.stringify(body.businessProfile)
              : null,
          }
        : {}),
      ...(body.privacyPrefs !== undefined
        ? { privacyPrefsJson: JSON.stringify(body.privacyPrefs) }
        : {}),
    },
  });

  return NextResponse.json({ saved: true });
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id;
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get('scope') || 'raw_texts';

  if (scope === 'raw_texts') {
    await prisma.$transaction([
      prisma.contractVersion.updateMany({
        where: { workspace: { userId } },
        data: { contractText: '', textRetained: false },
      }),
      prisma.contractReport.updateMany({
        where: { userId },
        data: { contractText: '', textRetained: false },
      }),
    ]);
    return NextResponse.json({ purgedRawTexts: true });
  }

  if (scope === 'all_contracts') {
    await prisma.$transaction([
      prisma.contractReport.deleteMany({ where: { userId } }),
      prisma.contractWorkspace.deleteMany({ where: { userId } }),
      prisma.paymentSession.deleteMany({ where: { userId } }),
    ]);
    return NextResponse.json({ deletedAllContracts: true });
  }

  return NextResponse.json({ error: 'Invalid scope' }, { status: 400 });
}

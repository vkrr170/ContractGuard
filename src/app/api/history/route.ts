import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = (session.user as any).id;
  const reports = await prisma.contractReport.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      contractName: true,
      riskScore: true,
      createdAt: true,
      receipt: {
        select: { txId: true, amount: true, asset: true, fromAddr: true, toAddr: true, createdAt: true },
      },
    },
  });

  return NextResponse.json({ reports });
}

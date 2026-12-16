import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// Save/update connected wallet address
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { algoAddress } = await req.json();
  const userId = (session.user as { id: string }).id;

  await prisma.user.update({ where: { id: userId }, data: { algoAddress } });
  return NextResponse.json({ success: true });
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = (session.user as { id: string }).id;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { algoAddress: true } });
  return NextResponse.json({ algoAddress: user?.algoAddress });
}

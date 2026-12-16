import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { inspectDocumentCompleteness } from '@/lib/document-inspector';
import { precheckContractContext } from '@/lib/ai';
import {
  ALGO_NETWORK,
  IS_TESTNET,
  PAYMENT_AMOUNT,
  computeRequestHash,
} from '@/lib/algorand';

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const body = await req.json();
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const completenessInput = body?.completeness;

  if (!text) {
    return NextResponse.json(
      { error: 'Please paste contract text or upload a document first.' },
      { status: 400 }
    );
  }

  const completeness = completenessInput?.status
    ? completenessInput
    : inspectDocumentCompleteness(text);

  if (!completeness.canAnalyze) {
    return NextResponse.json({
      completeness,
      precheck: null,
      cost: {
        amountMicroAlgo: PAYMENT_AMOUNT,
        amountAlgo: PAYMENT_AMOUNT / 1_000_000,
        network: ALGO_NETWORK,
        isTestNet: IS_TESTNET,
      },
      recoverableSession: null,
      existingReport: null,
    });
  }

  const contentHash = computeRequestHash({ text });
  const existingSession = await prisma.paymentSession.findFirst({
    where: {
      userId,
      requestHash: { contains: contentHash.slice(0, 16) },
      status: { in: ['PAID_PENDING_ANALYSIS', 'FAILED_RECOVERABLE'] },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      txId: true,
      errorMessage: true,
      paidAt: true,
    },
  });

  let precheck = null;
  try {
    precheck = await precheckContractContext(text, completeness);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Pre-check unavailable';
    return NextResponse.json(
      {
        completeness,
        precheck: null,
        precheckError: message,
        cost: {
          amountMicroAlgo: PAYMENT_AMOUNT,
          amountAlgo: PAYMENT_AMOUNT / 1_000_000,
          network: ALGO_NETWORK,
          isTestNet: IS_TESTNET,
        },
        recoverableSession: existingSession,
      },
      { status: 200 }
    );
  }

  return NextResponse.json({
    completeness,
    precheck,
    cost: {
      amountMicroAlgo: PAYMENT_AMOUNT,
      amountAlgo: PAYMENT_AMOUNT / 1_000_000,
      network: ALGO_NETWORK,
      isTestNet: IS_TESTNET,
    },
    recoverableSession: existingSession,
  });
}

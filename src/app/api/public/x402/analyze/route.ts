import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { buildX402Challenge, verifyX402Payment, PAYMENT_AMOUNT, PAYMENT_RECEIVER } from '@/lib/algorand';
import { analyzeContract } from '@/lib/ai';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const xPayment = req.headers.get('x-payment');
  const body = await req.json();
  const { text, contractName } = body;

  if (!text || text.trim().length < 50) {
    return NextResponse.json({ error: 'Contract text too short or missing' }, { status: 400 });
  }

  // ── No payment header → issue 402 challenge ──────────────────────────────
  if (!xPayment) {
    const nonce = uuidv4();
    const challenge = buildX402Challenge(nonce);
    return NextResponse.json(
      {
        error: 'Payment Required',
        accepts: [challenge],
      },
      {
        status: 402,
        headers: {
          'x-accepts-payment': JSON.stringify([challenge]),
        },
      }
    );
  }

  // ── Parse payment proof ───────────────────────────────────────────────────
  let txId: string, nonce: string;
  try {
    const proof = JSON.parse(xPayment);
    txId = proof.txId;
    nonce = proof.nonce;
    if (!txId || !nonce) throw new Error('Missing txId or nonce');
  } catch {
    return NextResponse.json({ error: 'Malformed X-PAYMENT header' }, { status: 400 });
  }

  // ── Verify on-chain ───────────────────────────────────────────────────────
  const { valid, fromAddr, error: verifyError } = await verifyX402Payment(txId, nonce);
  if (!valid) {
    return NextResponse.json({ error: verifyError || 'Payment verification failed' }, { status: 402 });
  }

  // ── Run AI analysis ───────────────────────────────────────────────────────
  let analysis;
  try {
    analysis = await analyzeContract(text);
  } catch (err: any) {
    return NextResponse.json({ error: 'AI analysis failed: ' + err.message }, { status: 500 });
  }

  // ── Save report + receipt ─────────────────────────────────────────────────
  const userId = (session.user as any).id;
  const report = await prisma.contractReport.create({
    data: {
      userId,
      contractName: contractName || 'Untitled Contract',
      contractText: text,
      riskScore: analysis.overallScore,
      analysisJson: JSON.stringify(analysis.clauses),
      receipt: {
        create: {
          txId,
          nonce,
          amount: PAYMENT_AMOUNT,
          asset: 'ALGO',
          network: 'algorand-testnet',
          fromAddr: fromAddr || '',
          toAddr: PAYMENT_RECEIVER,
        },
      },
    },
    include: { receipt: true },
  });

  return NextResponse.json({ analysis, reportId: report.id });
}

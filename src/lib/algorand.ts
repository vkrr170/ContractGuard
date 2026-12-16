import crypto from 'crypto';
import algosdk from 'algosdk';
import { prisma } from '@/lib/prisma';

const ALGOD_SERVER =
  process.env.ALGO_ALGOD_SERVER || 'https://testnet-api.algonode.cloud';
const INDEXER_SERVER =
  process.env.ALGO_INDEXER_SERVER || 'https://testnet-idx.algonode.cloud';

export const algodClient = new algosdk.Algodv2('', ALGOD_SERVER, 443);
export const indexerClient = new algosdk.Indexer('', INDEXER_SERVER, 443);

export const PAYMENT_RECEIVER = process.env.ALGO_RECEIVER_ADDRESS?.trim() || '';

function assertValidPaymentReceiver(): void {
  if (!algosdk.isValidAddress(PAYMENT_RECEIVER)) {
    throw new Error(
      'ALGO_RECEIVER_ADDRESS must be configured with a valid 58-character Algorand address.'
    );
  }
}

export const PAYMENT_AMOUNT = parseInt(
  process.env.ALGO_PAYMENT_AMOUNT || '100000',
  10
);
export const COMPARISON_PAYMENT_AMOUNT = parseInt(
  process.env.ALGO_COMPARISON_AMOUNT || '50000',
  10
);

export const ALGO_NETWORK: 'algorand-testnet' | 'algorand-mainnet' =
  process.env.NEXT_PUBLIC_ALGO_NETWORK === 'algorand-mainnet'
    ? 'algorand-mainnet'
    : 'algorand-testnet';

export const IS_TESTNET = ALGO_NETWORK === 'algorand-testnet';

export type PaymentPurpose =
  | 'CONTRACT_ANALYSIS'
  | 'TENDER_ANALYSIS'
  | 'VERSION_COMPARISON';

export interface X402Challenge {
  scheme: 'exact';
  network: 'algorand-testnet' | 'algorand-mainnet';
  isTestNet: boolean;
  asset: 'ALGO';
  amount: number;
  payTo: string;
  nonce: string;
  expiresAt: string;
  paymentSessionId?: string;
  purpose?: PaymentPurpose;
}

export function buildX402Challenge(
  nonce: string,
  options?: {
    amount?: number;
    expiresAt?: Date;
    paymentSessionId?: string;
    purpose?: PaymentPurpose;
  }
): X402Challenge {
  assertValidPaymentReceiver();
  const expiresAt = (
    options?.expiresAt || new Date(Date.now() + 15 * 60 * 1000)
  ).toISOString();
  return {
    scheme: 'exact',
    network: ALGO_NETWORK,
    isTestNet: IS_TESTNET,
    asset: 'ALGO',
    amount: options?.amount ?? PAYMENT_AMOUNT,
    payTo: PAYMENT_RECEIVER,
    nonce,
    expiresAt,
    paymentSessionId: options?.paymentSessionId,
    purpose: options?.purpose,
  };
}

export function computeRequestHash(parts: Record<string, unknown>): string {
  const canonical = JSON.stringify(parts, Object.keys(parts).sort());
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/** Safely decode a note field that may be base64 string, Uint8Array, or Buffer */
function decodeNote(note: unknown): string {
  if (!note) return '';
  try {
    if (note instanceof Uint8Array || Buffer.isBuffer(note)) {
      return Buffer.from(note).toString('utf8');
    }
    if (typeof note === 'string') {
      return Buffer.from(note, 'base64').toString('utf8');
    }
  } catch {}
  return '';
}

/** Normalise amount — algosdk v3 returns bigint in some responses */
function toNumber(v: unknown): number {
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number') return v;
  return 0;
}

async function verifyOnChainTransaction(
  txId: string,
  nonce: string,
  expectedAmount: number
): Promise<{ valid: boolean; fromAddr?: string; error?: string }> {
  try {
    assertValidPaymentReceiver();
    let txnInfo: Record<string, unknown> | null = null;

    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const result = (await indexerClient.lookupTransactionByID(txId).do()) as unknown as Record<string, unknown>;
        txnInfo =
          (result?.transaction as Record<string, unknown> | undefined) ?? result;
        if (txnInfo) break;
      } catch {
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    if (!txnInfo) {
      try {
        const pending = (await algodClient
          .pendingTransactionInformation(txId)
          .do()) as unknown as Record<string, unknown>;
        txnInfo = pending;
      } catch {
        return {
          valid: false,
          error:
            'Transaction not found on Algorand network yet. Please wait ~10 seconds and retry.',
        };
      }
    }

    if (!txnInfo) return { valid: false, error: 'Transaction not found' };

    const rawTxn = (txnInfo as { txn?: { txn?: Record<string, unknown> } }).txn?.txn;
    const txType =
      (txnInfo.txType as string | undefined) ??
      (txnInfo['tx-type'] as string | undefined) ??
      (rawTxn?.type as string | undefined);

    const paymentBlock = (txnInfo.paymentTransaction ??
      txnInfo['payment-transaction']) as Record<string, unknown> | undefined;

    const isPayment =
      txType === 'pay' ||
      txType === 'Payment' ||
      toNumber(txType) === 0 ||
      Boolean(paymentBlock);

    if (!isPayment) {
      return {
        valid: false,
        error: `Transaction type "${String(txType)}" is not a payment`,
      };
    }

    let receiver: string | null =
      (paymentBlock?.receiver as string | undefined) ??
      (paymentBlock?.Receiver as string | undefined) ??
      null;

    if (!receiver && rawTxn?.rcv) {
      try {
        receiver = algosdk.encodeAddress(rawTxn.rcv as Uint8Array);
      } catch {}
    }

    if (receiver !== PAYMENT_RECEIVER) {
      return {
        valid: false,
        error: `Wrong receiver: expected ${PAYMENT_RECEIVER.slice(0, 8)}… got ${String(receiver).slice(0, 8)}…`,
      };
    }

    const amount = toNumber(
      paymentBlock?.amount ?? paymentBlock?.Amount ?? rawTxn?.amt ?? 0
    );

    if (amount < expectedAmount) {
      return {
        valid: false,
        error: `Insufficient amount: ${amount} microALGO (need ${expectedAmount})`,
      };
    }

    const rawNote = txnInfo.note ?? rawTxn?.note;
    const noteStr = decodeNote(rawNote);
    if (!noteStr.includes(nonce)) {
      return {
        valid: false,
        error: `Nonce not found in transaction note (note: "${noteStr.slice(0, 60)}")`,
      };
    }

    const fromAddr =
      (txnInfo.sender as string | undefined) ??
      (rawTxn?.snd ? algosdk.encodeAddress(rawTxn.snd as Uint8Array) : undefined);

    return { valid: true, fromAddr };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unknown error verifying transaction';
    console.error('[X402] Verify error:', err);
    return { valid: false, error: message };
  }
}

/**
 * Legacy helper retained for compatibility — checks UsedNonce and verifies on-chain.
 */
export async function verifyX402Payment(
  txId: string,
  nonce: string,
  expectedAmount = PAYMENT_AMOUNT
): Promise<{ valid: boolean; fromAddr?: string; error?: string }> {
  const existingNonce = await prisma.usedNonce.findUnique({ where: { nonce } });
  if (existingNonce) {
    return { valid: false, error: 'Nonce already used (replay protection)' };
  }

  const verified = await verifyOnChainTransaction(txId, nonce, expectedAmount);
  if (!verified.valid) return verified;

  await prisma.usedNonce.create({ data: { nonce, txId } });
  return verified;
}

export async function initiateOrReusePaymentSession(params: {
  userId: string;
  workspaceId?: string;
  versionId?: string;
  purpose: PaymentPurpose;
  requestHash: string;
  amount: number;
  pendingPayloadJson?: string;
}) {
  const existing = await prisma.paymentSession.findFirst({
    where: {
      userId: params.userId,
      requestHash: params.requestHash,
      purpose: params.purpose,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existing) {
    if (existing.status === 'COMPLETED' && (existing.reportId || existing.comparisonId)) {
      return { state: 'ALREADY_COMPLETED' as const, session: existing };
    }
    if (
      existing.status === 'PAID_PENDING_ANALYSIS' ||
      existing.status === 'FAILED_RECOVERABLE'
    ) {
      return { state: 'PAID_RECOVERABLE' as const, session: existing };
    }
    if (
      existing.status === 'CHALLENGE_ISSUED' &&
      existing.expiresAt > new Date()
    ) {
      return {
        state: 'CHALLENGE' as const,
        session: existing,
        challenge: buildX402Challenge(existing.nonce, {
          amount: existing.amount,
          expiresAt: existing.expiresAt,
          paymentSessionId: existing.id,
          purpose: params.purpose,
        }),
      };
    }
  }

  const nonce = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const session = await prisma.paymentSession.create({
    data: {
      userId: params.userId,
      workspaceId: params.workspaceId ?? null,
      versionId: params.versionId ?? null,
      purpose: params.purpose,
      requestHash: params.requestHash,
      nonce,
      amount: params.amount,
      asset: 'ALGO',
      network: ALGO_NETWORK,
      payTo: PAYMENT_RECEIVER,
      status: 'CHALLENGE_ISSUED',
      pendingPayloadJson: params.pendingPayloadJson ?? null,
      expiresAt,
    },
  });

  return {
    state: 'CHALLENGE' as const,
    session,
    challenge: buildX402Challenge(nonce, {
      amount: params.amount,
      expiresAt,
      paymentSessionId: session.id,
      purpose: params.purpose,
    }),
  };
}

export async function verifyPaymentForSession(params: {
  txId: string;
  nonce: string;
  userId: string;
  expectedAmount?: number;
}) {
  const session = await prisma.paymentSession.findUnique({
    where: { nonce: params.nonce },
  });

  if (!session || session.userId !== params.userId) {
    // Fallback for external x402 callers that didn't bind a session row
    const fallback = await verifyX402Payment(
      params.txId,
      params.nonce,
      params.expectedAmount ?? PAYMENT_AMOUNT
    );
    return { ...fallback, session: null };
  }

  // If this session was already paid and verified, allow zero-cost retry with same txId
  if (
    (session.status === 'PAID_PENDING_ANALYSIS' ||
      session.status === 'FAILED_RECOVERABLE') &&
    session.txId === params.txId
  ) {
    return {
      valid: true,
      fromAddr: session.fromAddr ?? undefined,
      session,
    };
  }

  if (session.status === 'COMPLETED') {
    return {
      valid: false,
      error: 'This payment session has already been completed.',
      session,
    };
  }

  // Replay guard against another session using same nonce or txId
  const existingNonce = await prisma.usedNonce.findUnique({
    where: { nonce: params.nonce },
  });
  if (existingNonce && existingNonce.txId !== params.txId) {
    return {
      valid: false,
      error: 'Nonce already used for a different transaction (replay protection).',
      session,
    };
  }

  const verified = await verifyOnChainTransaction(
    params.txId,
    params.nonce,
    params.expectedAmount ?? session.amount
  );
  if (!verified.valid) {
    return { ...verified, session };
  }

  if (!existingNonce) {
    await prisma.usedNonce.create({
      data: { nonce: params.nonce, txId: params.txId },
    });
  }

  const updated = await prisma.paymentSession.update({
    where: { id: session.id },
    data: {
      status: 'PAID_PENDING_ANALYSIS',
      txId: params.txId,
      fromAddr: verified.fromAddr ?? null,
      paidAt: new Date(),
      errorMessage: null,
    },
  });

  return { valid: true, fromAddr: verified.fromAddr, session: updated };
}

export async function completePaymentSession(
  sessionId: string,
  refs: {
    reportId?: string;
    comparisonId?: string;
    workspaceId?: string;
    versionId?: string;
    clearPayload?: boolean;
  }
) {
  return prisma.paymentSession.update({
    where: { id: sessionId },
    data: {
      status: 'COMPLETED',
      reportId: refs.reportId ?? undefined,
      comparisonId: refs.comparisonId ?? undefined,
      workspaceId: refs.workspaceId ?? undefined,
      versionId: refs.versionId ?? undefined,
      completedAt: new Date(),
      errorMessage: null,
      ...(refs.clearPayload ? { pendingPayloadJson: null } : {}),
    },
  });
}

export async function failPaymentSessionRecoverable(
  sessionId: string,
  errorMessage: string
) {
  return prisma.paymentSession.update({
    where: { id: sessionId },
    data: {
      status: 'FAILED_RECOVERABLE',
      errorMessage: errorMessage.slice(0, 1000),
    },
  });
}

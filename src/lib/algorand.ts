import algosdk from 'algosdk';
import { prisma } from '@/lib/prisma';

const ALGOD_SERVER = 'https://testnet-api.algonode.cloud';
const INDEXER_SERVER = 'https://testnet-idx.algonode.cloud';

export const algodClient = new algosdk.Algodv2('', ALGOD_SERVER, 443);
export const indexerClient = new algosdk.Indexer('', INDEXER_SERVER, 443);

export const PAYMENT_RECEIVER = process.env.ALGO_RECEIVER_ADDRESS || 'RWJLJCMQAFZ2YANTAFLYNZWFQIJGKQMEF7R7LHKBHQDIDNM4KGXNLKRMU';
export const PAYMENT_AMOUNT = parseInt(process.env.ALGO_PAYMENT_AMOUNT || '100000');

export interface X402Challenge {
  scheme: 'exact';
  network: 'algorand-testnet';
  asset: 'ALGO';
  amount: number;
  payTo: string;
  nonce: string;
  expiresAt: string;
}

export function buildX402Challenge(nonce: string): X402Challenge {
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  return {
    scheme: 'exact',
    network: 'algorand-testnet',
    asset: 'ALGO',
    amount: PAYMENT_AMOUNT,
    payTo: PAYMENT_RECEIVER,
    nonce,
    expiresAt,
  };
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

export async function verifyX402Payment(
  txId: string,
  nonce: string
): Promise<{ valid: boolean; fromAddr?: string; error?: string }> {
  // Replay-protection check
  const existingNonce = await prisma.usedNonce.findUnique({ where: { nonce } });
  if (existingNonce) {
    return { valid: false, error: 'Nonce already used (replay protection)' };
  }

  try {
    // ── Fetch transaction (indexer → algod pending fallback) ────────
    let txnInfo: any = null;

    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const result = await indexerClient.lookupTransactionByID(txId).do();
        txnInfo = result.transaction ?? result;
        if (txnInfo) break;
      } catch {
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    if (!txnInfo) {
      try {
        const pending = await algodClient.pendingTransactionInformation(txId).do();
        txnInfo = pending;
      } catch {
        return { valid: false, error: 'Transaction not found on Algorand TestNet. Please wait ~10 s and retry.' };
      }
    }

    if (!txnInfo) return { valid: false, error: 'Transaction not found' };

    // ── DEBUG: log the keys so we can see the real shape ───────────
    console.log('[X402] txnInfo keys:', Object.keys(txnInfo));

    // ── Type check — handle both camelCase (algosdk v3) and kebab ──
    // algosdk v3 indexer:  txnInfo.txType === 'pay'
    // algosdk v3 pending:  txnInfo.txn.txn fields
    // older REST JSON:     txnInfo['tx-type'] === 'pay'
    const txType: string | undefined =
      txnInfo.txType ??            // algosdk v3 camelCase
      txnInfo['tx-type'] ??        // raw REST kebab-case
      txnInfo?.txn?.txn?.type;     // pending pool raw

    const paymentBlock =
      txnInfo.paymentTransaction ??       // algosdk v3 camelCase
      txnInfo['payment-transaction'];     // raw REST kebab-case

    const isPayment =
      txType === 'pay' ||
      txType === 'Payment' ||
      toNumber(txType as any) === 0 ||
      !!paymentBlock;

    if (!isPayment) {
      return { valid: false, error: `Transaction type "${txType}" is not a payment` };
    }

    // ── Receiver check ──────────────────────────────────────────────
    let receiver: string | null =
      paymentBlock?.receiver ??                    // indexer camelCase/kebab
      paymentBlock?.Receiver ??
      null;

    if (!receiver && txnInfo?.txn?.txn?.rcv) {
      try { receiver = algosdk.encodeAddress(txnInfo.txn.txn.rcv); } catch {}
    }

    if (receiver !== PAYMENT_RECEIVER) {
      return { valid: false, error: `Wrong receiver: expected ${PAYMENT_RECEIVER.slice(0,8)}… got ${String(receiver).slice(0,8)}…` };
    }

    // ── Amount check ────────────────────────────────────────────────
    const amount = toNumber(
      paymentBlock?.amount ??
      paymentBlock?.Amount ??
      txnInfo?.txn?.txn?.amt ??
      0
    );

    if (amount < PAYMENT_AMOUNT) {
      return { valid: false, error: `Insufficient amount: ${amount} microALGO (need ${PAYMENT_AMOUNT})` };
    }

    // ── Nonce check (in transaction note) ───────────────────────────
    const rawNote =
      txnInfo.note ??                 // algosdk v3 Uint8Array or base64 string
      txnInfo?.txn?.txn?.note;

    const noteStr = decodeNote(rawNote);

    if (!noteStr.includes(nonce)) {
      return { valid: false, error: `Nonce not found in transaction note (note: "${noteStr.slice(0, 60)}")` };
    }

    // ── Extract sender ──────────────────────────────────────────────
    const fromAddr =
      txnInfo.sender ??
      (txnInfo?.txn?.txn?.snd ? algosdk.encodeAddress(txnInfo.txn.txn.snd) : undefined);

    // Mark nonce as used
    await prisma.usedNonce.create({ data: { nonce, txId } });

    return { valid: true, fromAddr };
  } catch (err: any) {
    console.error('[X402] Verify error:', err);
    return { valid: false, error: err.message || 'Unknown error verifying transaction' };
  }
}

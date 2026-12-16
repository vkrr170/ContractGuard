'use client';

import type { PeraWalletConnect } from '@perawallet/connect';
import algosdk from 'algosdk';
import type { X402Challenge } from '@/lib/algorand';

let peraWalletInstance: PeraWalletConnect | null = null;

export async function getPeraWalletClient(): Promise<PeraWalletConnect> {
  if (!peraWalletInstance) {
    const { PeraWalletConnect } = await import('@perawallet/connect');
    peraWalletInstance = new PeraWalletConnect();
  }
  return peraWalletInstance;
}

export async function connectPeraWallet(): Promise<string> {
  const wallet = await getPeraWalletClient();
  const accounts = await wallet.connect();
  const addr = accounts[0];
  await fetch('/api/wallet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ algoAddress: addr }),
  });
  return addr;
}

export async function disconnectPeraWallet(): Promise<void> {
  const wallet = await getPeraWalletClient();
  await wallet.disconnect();
  await fetch('/api/wallet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ algoAddress: null }),
  });
}

export async function reconnectPeraSession(): Promise<string | null> {
  try {
    const wallet = await getPeraWalletClient();
    const accounts = await wallet.reconnectSession();
    return accounts?.[0] ?? null;
  } catch {
    return null;
  }
}

export async function executeAlgorandX402Payment(params: {
  challenge: X402Challenge;
  senderAddress: string;
  onStatus?: (msg: string) => void;
}): Promise<{ txId: string; nonce: string }> {
  const algodServer =
    params.challenge.network === 'algorand-mainnet'
      ? 'https://mainnet-api.algonode.cloud'
      : 'https://testnet-api.algonode.cloud';

  params.onStatus?.('Building Algorand transaction…');
  const algodClient = new algosdk.Algodv2('', algodServer, 443);
  const suggestedParams = await algodClient.getTransactionParams().do();

  // Privacy safeguard: only x402 flag + nonce in on-chain note (never contract text or PII)
  const noteBytes = new TextEncoder().encode(
    JSON.stringify({ x402: true, nonce: params.challenge.nonce })
  );

  const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
    sender: params.senderAddress,
    receiver: params.challenge.payTo,
    amount: params.challenge.amount,
    note: noteBytes,
    suggestedParams,
  });

  params.onStatus?.('Waiting for Pera Wallet signature…');
  const wallet = await getPeraWalletClient();
  const signedTxns = await wallet.signTransaction([
    [{ txn, signers: [params.senderAddress] }],
  ]);

  params.onStatus?.(
    `Submitting transaction to ${params.challenge.isTestNet ? 'Algorand TestNet' : 'Algorand MainNet'}…`
  );
  const submitResult = (await algodClient
    .sendRawTransaction(signedTxns[0])
    .do()) as unknown as Record<string, unknown>;
  const txId =
    (submitResult.txId as string) ||
    (submitResult.txid as string) ||
    (submitResult['tx-id'] as string) ||
    String(submitResult);

  params.onStatus?.('Waiting for Algorand confirmation (~5s)…');
  try {
    await algosdk.waitForConfirmation(algodClient, txId, 10);
  } catch {
    await new Promise(r => setTimeout(r, 5000));
  }

  return { txId, nonce: params.challenge.nonce };
}

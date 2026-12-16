'use client';

import type { X402Challenge } from '@/lib/algorand';

interface PaywallModalProps {
  challenge: X402Challenge;
  algoAddress: string;
  title?: string;
  description?: string;
  connecting?: boolean;
  onPay: () => void;
  onCancel: () => void;
  onConnectWallet: () => void;
}

export default function PaywallModal({
  challenge,
  algoAddress,
  title = 'X402 Payment Authorization',
  description = 'Pay-per-analysis via Algorand x402. Your payment is verified before running AI and is protected against duplicate charges if analysis needs a retry.',
  connecting = false,
  onPay,
  onCancel,
  onConnectWallet,
}: PaywallModalProps) {
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="paywall-title">
      <div className="modal">
        <div className="modal-icon">⚡</div>
        <h2 id="paywall-title">{title}</h2>
        <p className="modal-subtitle">{description}</p>

        <div className="payment-amount-big">
          {(challenge.amount / 1_000_000).toFixed(2)} ALGO
        </div>

        <div className="payment-detail-row">
          <span>Network</span>
          <span>
            {challenge.isTestNet ? (
              <span className="badge badge-testnet">Algorand TestNet (Demo Tokens)</span>
            ) : (
              'Algorand MainNet (Real Payment)'
            )}
          </span>
        </div>
        <div className="payment-detail-row">
          <span>Receiver</span>
          <span className="font-mono text-xs">
            {challenge.payTo.slice(0, 10)}…{challenge.payTo.slice(-8)}
          </span>
        </div>
        <div className="payment-detail-row">
          <span>Nonce</span>
          <span className="font-mono text-xs">{challenge.nonce.slice(0, 14)}…</span>
        </div>
        <div className="payment-detail-row">
          <span>Expires</span>
          <span>{new Date(challenge.expiresAt).toLocaleTimeString()}</span>
        </div>

        <div className="alert alert-info mt-3 text-xs">
          Privacy guarantee: Only the payment nonce is recorded on-chain. No contract text, party names, or findings are ever stored on Algorand.
        </div>

        {!algoAddress && (
          <div className="alert alert-warning mt-3 text-xs">
            Connect your Pera Wallet now to authorize this payment. You never need a wallet just to explore or preview.
          </div>
        )}

        <div className="modal-actions">
          {algoAddress ? (
            <button id="pay-btn" type="button" className="btn btn-primary" onClick={onPay}>
              Pay {(challenge.amount / 1_000_000).toFixed(2)} ALGO with Pera
            </button>
          ) : (
            <button
              id="connect-pay-btn"
              type="button"
              className="btn btn-primary"
              onClick={onConnectWallet}
              disabled={connecting}
            >
              {connecting ? 'Connecting…' : 'Connect Pera Wallet'}
            </button>
          )}
          <button id="cancel-pay-btn" type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { PeraWalletConnect } from '@perawallet/connect';
import algosdk from 'algosdk';
import { AnalysisResult, ClauseRisk } from '@/lib/ai';

// Singleton Pera Wallet instance
let peraWallet: PeraWalletConnect | null = null;
function getPeraWallet() {
  if (!peraWallet) {
    peraWallet = new PeraWalletConnect();
  }
  return peraWallet;
}

const ALGOD_SERVER = 'https://testnet-api.algonode.cloud';

interface X402Challenge {
  scheme: string;
  network: string;
  asset: string;
  amount: number;
  payTo: string;
  nonce: string;
  expiresAt: string;
}

interface Props {
  initialAlgoAddress?: string;
  userId: string;
}

export default function ContractAnalyzer({ initialAlgoAddress, userId }: Props) {
  // Input state
  const [tab, setTab] = useState<'paste' | 'upload'>('paste');
  const [text, setText] = useState('');
  const [contractName, setContractName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Wallet state
  const [algoAddress, setAlgoAddress] = useState(initialAlgoAddress || '');
  const [walletConnecting, setWalletConnecting] = useState(false);

  // Restore wallet session on page load
  useEffect(() => {
    if (initialAlgoAddress) {
      getPeraWallet().reconnectSession().catch(() => {
        // If reconnect fails, the user will just need to click connect again
        console.warn('Failed to automatically reconnect Pera Wallet session');
      });
    }
  }, [initialAlgoAddress]);

  // Analysis state
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState('');

  // X402 paywall state
  const [showPaywall, setShowPaywall] = useState(false);
  const [challenge, setChallenge] = useState<X402Challenge | null>(null);

  // ── Wallet ────────────────────────────────────────────────────────
  const connectWallet = async () => {
    setWalletConnecting(true);
    try {
      const wallet = getPeraWallet();
      const accounts = await wallet.connect();
      const addr = accounts[0];
      setAlgoAddress(addr);
      // Save to profile
      await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ algoAddress: addr }),
      });
    } catch (e: any) {
      if (e?.data?.type !== 'CONNECT_MODAL_CLOSED') {
        setError('Failed to connect wallet: ' + (e?.message || e));
      }
    } finally {
      setWalletConnecting(false);
    }
  };

  const disconnectWallet = async () => {
    getPeraWallet().disconnect();
    setAlgoAddress('');
    await fetch('/api/wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ algoAddress: null }),
    });
  };

  // ── File handling ─────────────────────────────────────────────────
  const handleFile = (f: File) => {
    setFile(f);
    setText('');
  };
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, []);

  const extractFileText = async (f: File): Promise<string> => {
    const form = new FormData();
    form.append('file', f);
    setStatus('Extracting text from document…');
    const res = await fetch('/api/extract-text', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data.text;
  };

  // ── Analysis flow ─────────────────────────────────────────────────
  const doAnalysis = async (paymentHeader?: string) => {
    let contractText = text;
    if (tab === 'upload' && file) {
      contractText = await extractFileText(file);
    }

    if (!contractText || contractText.trim().length < 50) {
      setError('Please provide a contract (minimum 50 characters).');
      return;
    }

    setStatus('Sending request to protected endpoint…');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (paymentHeader) headers['x-payment'] = paymentHeader;

    const res = await fetch('/api/public/x402/analyze', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text: contractText, contractName: contractName || (file?.name ?? 'Contract') }),
    });

    if (res.status === 402) {
      const data = await res.json();
      const c: X402Challenge = data.accepts?.[0];
      if (!c) {
        // Payment verification failed — show the real error from server
        throw new Error(data.error || 'Payment verification failed. Please try again.');
      }
      setChallenge(c);
      setShowPaywall(true);
      setStatus('');
      return;
    }

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Analysis failed');
    }

    const data = await res.json();
    setResult(data.analysis);
  };

  const handleAnalyze = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    setStatus('');
    try {
      await doAnalysis();
    } catch (e: any) {
      setError(e.message);
    } finally {
      if (!showPaywall) setLoading(false);
    }
  };

  // ── X402 Pera Wallet payment ──────────────────────────────────────
  const handlePayAndAnalyze = async () => {
    if (!challenge) return;
    if (!algoAddress) {
      setError('Connect your Pera Wallet first.');
      setShowPaywall(false);
      return;
    }

    setShowPaywall(false);
    setStatus('Building transaction…');

    try {
      const algodClient = new algosdk.Algodv2('', ALGOD_SERVER, 443);
      const params = await algodClient.getTransactionParams().do();

      const noteBytes = new TextEncoder().encode(
        JSON.stringify({ x402: true, nonce: challenge.nonce })
      );

      const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
        sender: algoAddress,
        receiver: challenge.payTo,
        amount: challenge.amount,
        note: noteBytes,
        suggestedParams: params,
      });

      setStatus('Waiting for Pera Wallet signature…');
      const wallet = getPeraWallet();
      const signedTxns = await wallet.signTransaction([
        [{ txn, signers: [algoAddress] }],
      ]);

      setStatus('Submitting transaction to Algorand TestNet…');
      const submitResult = await algodClient.sendRawTransaction(signedTxns[0]).do() as any;
      const txId: string = submitResult.txId || submitResult.txid || submitResult['tx-id'] || submitResult;

      // Wait for confirmation on-chain (up to 10 rounds)
      setStatus('Waiting for Algorand confirmation (this may take ~5s)…');
      try {
        await algosdk.waitForConfirmation(algodClient, txId, 10);
      } catch {
        // waitForConfirmation may fail if already confirmed — proceed anyway
        await new Promise(r => setTimeout(r, 5000));
      }

      const paymentProof = JSON.stringify({ txId, nonce: challenge.nonce });
      setStatus('Payment confirmed ✓ — running AI analysis…');

      setLoading(true);
      await doAnalysis(paymentProof);
    } catch (e: any) {
      setError('Payment failed: ' + (e?.message || e));
    } finally {
      setLoading(false);
      setStatus('');
    }
  };

  // ── Render ────────────────────────────────────────────────────────
  const severityLevel = result
    ? result.overallScore >= 70 ? 'high' : result.overallScore >= 40 ? 'medium' : 'low'
    : 'low';

  const categoryColor: Record<string, string> = {
    indemnity: '#ef4444', 'liability cap': '#f97316', termination: '#a855f7',
    'auto-renewal': '#eab308', 'payment terms': '#3b82f6', 'IP assignment': '#ec4899',
    confidentiality: '#14b8a6', jurisdiction: '#8b5cf6', 'non-compete': '#f59e0b',
    'data protection': '#06b6d4', 'force majeure': '#6366f1',
  };

  return (
    <div>
      {/* Wallet Banner */}
      <div className="wallet-banner">
        <div>
          <div style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Algorand TestNet Wallet</div>
          {algoAddress ? (
            <div className="wallet-badge">
              <span className="wallet-dot" />
              {algoAddress.slice(0, 8)}…{algoAddress.slice(-6)}
            </div>
          ) : (
            <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>Not connected — required for X402 payment</div>
          )}
        </div>
        {algoAddress ? (
          <button className="btn btn-ghost btn-sm" onClick={disconnectWallet}>Disconnect</button>
        ) : (
          <button id="connect-wallet-btn" className="btn btn-primary btn-sm" onClick={connectWallet} disabled={walletConnecting}>
            {walletConnecting ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Connecting…</> : '🔗 Connect Pera Wallet'}
          </button>
        )}
      </div>

      {/* Input card */}
      <div className="card mb-6 animate-in">
        <div className="form-group">
          <label className="form-label" htmlFor="contract-name">Contract Name (optional)</label>
          <input id="contract-name" className="form-input" placeholder="e.g. NDA with Acme Corp"
            value={contractName} onChange={e => setContractName(e.target.value)} />
        </div>

        {/* Tabs */}
        <div className="tabs">
          <button className={`tab-btn ${tab === 'paste' ? 'active' : ''}`} onClick={() => setTab('paste')}>📝 Paste Text</button>
          <button className={`tab-btn ${tab === 'upload' ? 'active' : ''}`} onClick={() => setTab('upload')}>📎 Upload File</button>
        </div>

        {tab === 'paste' && (
          <textarea
            id="contract-text"
            className="form-input"
            placeholder="Paste your contract text here…"
            value={text}
            onChange={e => setText(e.target.value)}
          />
        )}

        {tab === 'upload' && (
          <>
            <div
              id="upload-zone"
              className={`upload-zone ${dragging ? 'dragging' : ''}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              {file ? (
                <>
                  <div className="icon-container">📄</div>
                  <p><strong>{file.name}</strong> ({(file.size / 1024).toFixed(1)} KB)</p>
                </>
              ) : (
                <>
                  <div className="icon-container">📁</div>
                  <p>Drop a <strong>PDF or DOCX</strong> here, or <strong>click to browse</strong></p>
                </>
              )}
            </div>
            <input id="file-input" ref={fileRef} type="file" accept=".pdf,.docx,.doc"
              onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </>
        )}

        {error && <p className="form-error mt-3">{error}</p>}

        <button
          id="analyze-btn"
          className="btn btn-primary btn-lg mt-4 w-full"
          onClick={handleAnalyze}
          disabled={loading || (tab === 'paste' ? text.trim().length < 50 : !file)}
        >
          {loading ? <><span className="spinner" /> Analyzing…</> : '⚖️ Analyse Contract (0.1 ALGO via X402)'}
        </button>

        {status && (
          <div className="status-bar mt-4">
            <span className="spinner" style={{ borderTopColor: 'var(--accent)', borderColor: 'rgba(6,182,212,.2)' }} />
            {status}
          </div>
        )}
      </div>

      {/* Results */}
      {result && (
        <div className="animate-in" style={{ animationDelay: '0.2s' }}>
          {/* Risk score */}
          <div className="card mb-6" style={{ display: 'flex', alignItems: 'center', gap: '2.5rem', flexWrap: 'wrap' }}>
            <div className={`risk-score-ring ${severityLevel}`}>
              {result.overallScore}
              <span className="risk-score-label">/ 100</span>
            </div>
            <div>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.375rem' }}>Contract Risk Analysis</h2>
              <p style={{ color: 'var(--text-2)' }}>
                Found <strong>{result.clauses.length}</strong> risky clause{result.clauses.length !== 1 ? 's' : ''}.
                Overall severity: <span style={{ color: `var(--${severityLevel})`, fontWeight: 700, textTransform: 'capitalize' }}>{severityLevel}</span>
              </p>
            </div>
          </div>

          {/* Clause cards */}
          {result.clauses.map((c, i) => (
            <ClauseCard key={i} clause={c} categoryColor={categoryColor} index={i} />
          ))}
        </div>
      )}

      {/* X402 Paywall Modal */}
      {showPaywall && challenge && (
        <PaywallModal
          challenge={challenge}
          algoAddress={algoAddress}
          onPay={handlePayAndAnalyze}
          onCancel={() => { setShowPaywall(false); setLoading(false); }}
          onConnectWallet={connectWallet}
        />
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function ClauseCard({ clause, categoryColor, index }: { clause: ClauseRisk; categoryColor: Record<string, string>; index: number }) {
  const [copied, setCopied] = useState(false);
  const color = categoryColor[clause.category.toLowerCase()] || 'var(--primary)';

  const copy = (txt: string) => {
    navigator.clipboard.writeText(txt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`clause-card severity-${clause.severity} animate-in`} style={{ animationDelay: `${index * 0.06}s` }}>
      <div className="clause-header">
        <span className="clause-category" style={{ background: color + '20', color }}>
          {clause.category}
        </span>
        <span className={`severity-badge ${clause.severity}`}>
          {clause.severity === 'high' ? '🔴' : clause.severity === 'medium' ? '🟡' : '🟢'}
          {clause.severity}
        </span>
      </div>

      <div className="clause-text-box">
        <em>&ldquo;{clause.clause}&rdquo;</em>
        <button className="copy-btn" onClick={() => copy(clause.clause)}>{copied ? '✓ Copied' : 'Copy'}</button>
      </div>

      <div className="clause-risk-label">⚠️ Risk Exposure</div>
      <div className="clause-risk-text">{clause.risk}</div>

      <div className="clause-alt-label">✅ Safer Alternative</div>
      <div className="clause-text-box" style={{ borderColor: 'rgba(34,197,94,.2)' }}>
        {clause.alternative}
        <button className="copy-btn" onClick={() => copy(clause.alternative)}>{copied ? '✓' : 'Copy'}</button>
      </div>
    </div>
  );
}

function PaywallModal({ challenge, algoAddress, onPay, onCancel, onConnectWallet }: {
  challenge: X402Challenge;
  algoAddress: string;
  onPay: () => void;
  onCancel: () => void;
  onConnectWallet: () => void;
}) {
  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-icon">⚡</div>
        <h2>X402 Payment Required</h2>
        <p className="modal-subtitle">This analysis is gated behind an Algorand micropayment.</p>

        <div className="payment-amount-big">
          {(challenge.amount / 1_000_000).toFixed(2)} ALGO
        </div>

        <div className="payment-detail-row">
          <span>Network</span><span>Algorand TestNet</span>
        </div>
        <div className="payment-detail-row">
          <span>Receiver</span><span>{challenge.payTo.slice(0, 10)}…{challenge.payTo.slice(-8)}</span>
        </div>
        <div className="payment-detail-row">
          <span>Nonce</span><span>{challenge.nonce.slice(0, 14)}…</span>
        </div>
        <div className="payment-detail-row">
          <span>Expires</span><span>{new Date(challenge.expiresAt).toLocaleTimeString()}</span>
        </div>

        {!algoAddress && (
          <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.25)', borderRadius: '0.5rem', fontSize: '0.875rem', color: 'var(--high)', textAlign: 'center' }}>
            ⚠️ Connect Pera Wallet first to pay
          </div>
        )}

        <div className="modal-actions">
          {algoAddress ? (
            <button id="pay-btn" className="btn btn-primary" onClick={onPay}>
              🔐 Pay with Pera Wallet
            </button>
          ) : (
            <button id="connect-pay-btn" className="btn btn-primary" onClick={onConnectWallet}>
              🔗 Connect Wallet
            </button>
          )}
          <button id="cancel-pay-btn" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

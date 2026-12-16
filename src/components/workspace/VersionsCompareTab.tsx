'use client';

import { useState, useRef } from 'react';
import PaywallModal from '@/components/PaywallModal';
import type { X402Challenge } from '@/lib/algorand';
import {
  connectPeraWallet,
  executeAlgorandX402Payment,
} from '@/lib/wallet-client';
import type { DiffBlock } from '@/lib/diff';
import type { VersionComparisonPayload } from '@/lib/types';

export interface VersionRow {
  id: string;
  versionNumber: number;
  versionLabel: string;
  documentKind: string;
  fileName: string | null;
  contractText: string;
  textRetained: boolean;
  wasRedacted: boolean;
  createdAt: string;
}

export interface ComparisonRow {
  id: string;
  baseVersionId: string;
  revisedVersionId: string;
  summaryVerdict: string | null;
  comparisonJson: string;
  createdAt: string;
  baseVersion: { id: string; versionNumber: number; versionLabel: string };
  revisedVersion: { id: string; versionNumber: number; versionLabel: string };
}

type FullComparisonView = VersionComparisonPayload & {
  structuralDiff?: {
    blocks: DiffBlock[];
    stats: { unchanged: number; added: number; removed: number; modified: number };
  };
};

export default function VersionsCompareTab({
  workspaceId,
  isTender,
  versions,
  comparisons,
  initialAlgoAddress,
  onRefresh,
}: {
  workspaceId: string;
  isTender: boolean;
  versions: VersionRow[];
  comparisons: ComparisonRow[];
  initialAlgoAddress: string;
  onRefresh: () => Promise<void> | void;
}) {
  const [algoAddress, setAlgoAddress] = useState(initialAlgoAddress);
  const [connecting, setConnecting] = useState(false);

  // Upload revised version state
  const [newLabel, setNewLabel] = useState('');
  const [documentKind, setDocumentKind] = useState<
    'REVISION' | 'CORRIGENDUM' | 'ANNEXURE' | 'CLARIFICATION'
  >(isTender ? 'CORRIGENDUM' : 'REVISION');
  const [attachToBase, setAttachToBase] = useState(versions[0]?.id || '');
  const [newText, setNewText] = useState('');
  const [fileName, setFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Compare state
  const [baseId, setBaseId] = useState(versions[0]?.id || '');
  const [revisedId, setRevisedId] = useState(
    versions[versions.length - 1]?.id || ''
  );
  const [comparing, setComparing] = useState(false);
  const [compareStatus, setCompareStatus] = useState('');
  const [compareError, setCompareError] = useState('');
  const [challenge, setChallenge] = useState<X402Challenge | null>(null);
  const [recoverableSessionId, setRecoverableSessionId] = useState<string | null>(
    null
  );

  const [activeComparison, setActiveComparison] =
    useState<FullComparisonView | null>(() => {
      if (comparisons[0]) {
        try {
          return JSON.parse(comparisons[0].comparisonJson) as FullComparisonView;
        } catch {
          return null;
        }
      }
      return null;
    });

  const handleFileUpload = async (file: File) => {
    setUploadError('');
    setFileName(file.name);
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/extract-text', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) {
      setUploadError(data.error || 'Failed to read file');
      return;
    }
    setNewText(data.text);
  };

  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    setUploadError('');
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          versionLabel: newLabel,
          documentKind,
          text: newText,
          fileName: fileName || undefined,
          attachToBaseVersionId: attachToBase || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add version');
      setNewText('');
      setNewLabel('');
      setFileName('');
      setRevisedId(data.version.id);
      await onRefresh();
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const runComparison = async (opts?: {
    paymentHeader?: string;
    paymentSessionId?: string;
  }) => {
    setComparing(true);
    setCompareError('');
    setCompareStatus('Comparing contract versions…');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (opts?.paymentHeader) headers['x-payment'] = opts.paymentHeader;

      const res = await fetch(`/api/workspaces/${workspaceId}/compare`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          baseVersionId: baseId,
          revisedVersionId: revisedId,
          paymentSessionId: opts?.paymentSessionId,
        }),
      });

      if (res.status === 402) {
        const data = await res.json();
        const c = data.accepts?.[0] as X402Challenge | undefined;
        if (!c) throw new Error(data.error || 'Payment verification failed');
        setChallenge(c);
        setCompareStatus('');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        if (data.recoverable && data.paymentSessionId) {
          setRecoverableSessionId(data.paymentSessionId);
        }
        throw new Error(data.error || 'Comparison failed');
      }

      setRecoverableSessionId(null);
      setActiveComparison(data.parsed);
      await onRefresh();
    } catch (err: unknown) {
      setCompareError(err instanceof Error ? err.message : 'Comparison error');
    } finally {
      setComparing(false);
      setCompareStatus('');
    }
  };

  const handlePayAndCompare = async () => {
    if (!challenge || !algoAddress) return;
    const activeChallenge = challenge;
    setChallenge(null);
    setComparing(true);
    try {
      const proof = await executeAlgorandX402Payment({
        challenge: activeChallenge,
        senderAddress: algoAddress,
        onStatus: msg => setCompareStatus(msg),
      });
      await runComparison({ paymentHeader: JSON.stringify(proof) });
    } catch (err: unknown) {
      setCompareError(
        err instanceof Error ? err.message : 'Algorand payment failed'
      );
      setComparing(false);
      setCompareStatus('');
    }
  };

  return (
    <div className="flex-col gap-4">
      {/* Stored Versions */}
      <div className="card">
        <h3 className="mb-3" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Document Versions & Supporting Addenda ({versions.length})
        </h3>
        <div className="flex-col gap-2">
          {versions.map(v => (
            <div
              key={v.id}
              className="flex items-center justify-between flex-wrap gap-2"
              style={{
                padding: '0.7rem 0.9rem',
                borderRadius: '0.55rem',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
              }}
            >
              <div>
                <strong className="text-sm">{v.versionLabel}</strong>
                <div className="text-xs text-muted">
                  Kind: {v.documentKind} · Uploaded{' '}
                  {new Date(v.createdAt).toLocaleString()}
                  {v.fileName ? ` · File: ${v.fileName}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {v.wasRedacted && <span className="badge badge-info">Redacted</span>}
                {!v.textRetained && (
                  <span className="badge badge-medium">Text Purged (Ephemeral)</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Upload Revised Version / Corrigendum */}
      <form className="card" onSubmit={handleSaveVersion}>
        <h3 className="mb-1" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          {isTender
            ? 'Add Corrigendum, Addendum or Revised Tender Document'
            : 'Upload Revised Contract Version or Supporting Annexure'}
        </h3>
        <p className="text-xs text-muted mb-3">
          Upload or paste a revised draft from the counterparty to verify whether your requested amendments were genuinely incorporated.
        </p>

        <div className="grid-3">
          <div className="form-group">
            <label className="form-label">Document Kind</label>
            <select
              className="form-input"
              value={documentKind}
              onChange={e =>
                setDocumentKind(
                  e.target.value as
                    | 'REVISION'
                    | 'CORRIGENDUM'
                    | 'ANNEXURE'
                    | 'CLARIFICATION'
                )
              }
            >
              <option value="REVISION">Revised Agreement / Draft</option>
              <option value="CORRIGENDUM">Tender Corrigendum / Addendum</option>
              <option value="ANNEXURE">Supporting Annexure / Schedule</option>
              <option value="CLARIFICATION">Official Clarification</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Version Label (optional)</label>
            <input
              className="form-input"
              value={newLabel}
              onChange={e => setNewLabel(e.target.value)}
              placeholder={
                isTender ? 'e.g. Corrigendum #1' : 'e.g. Counterparty Redline v2'
              }
            />
          </div>
          {['CORRIGENDUM', 'ANNEXURE', 'CLARIFICATION'].includes(documentKind) && (
            <div className="form-group">
              <label className="form-label">Merge With Existing Version</label>
              <select
                className="form-input"
                value={attachToBase}
                onChange={e => setAttachToBase(e.target.value)}
              >
                <option value="">Store standalone</option>
                {versions.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.versionLabel}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 mb-3">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            📎 Extract from PDF / DOCX / TXT
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.doc,.txt,.md"
            style={{ display: 'none' }}
            onChange={e => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
          />
          {fileName && <span className="text-xs text-muted">Loaded: {fileName}</span>}
        </div>

        <div className="form-group">
          <textarea
            className="form-input"
            style={{ minHeight: '140px' }}
            value={newText}
            onChange={e => setNewText(e.target.value)}
            placeholder="Paste revised contract or corrigendum text here, or extract from a file above…"
            required
          />
        </div>

        {uploadError && <p className="form-error mb-3">{uploadError}</p>}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={uploading || newText.trim().length < 30}
        >
          {uploading ? 'Saving Version…' : 'Save New Version to Workspace'}
        </button>
      </form>

      {/* Compare Two Versions */}
      <div className="card">
        <h3 className="mb-1" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Semantic Version Comparison (0.05 ALGO via x402)
        </h3>
        <p className="text-xs text-muted mb-3">
          Compares practical legal and commercial impact between two versions — never assuming a risk is resolved just because words changed.
        </p>

        {versions.length < 2 ? (
          <p className="text-xs text-muted">
            Upload at least one revised version above to run a side-by-side comparison.
          </p>
        ) : (
          <>
            <div className="grid-2 mb-3">
              <div className="form-group">
                <label className="form-label">Base Version</label>
                <select
                  className="form-input"
                  value={baseId}
                  onChange={e => setBaseId(e.target.value)}
                >
                  {versions.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.versionLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Revised Version</label>
                <select
                  className="form-input"
                  value={revisedId}
                  onChange={e => setRevisedId(e.target.value)}
                >
                  {versions.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.versionLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {compareError && <p className="form-error mb-2">{compareError}</p>}
            {compareStatus && (
              <div className="status-bar mb-3">
                <span className="spinner" /> {compareStatus}
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                className="btn btn-primary"
                disabled={comparing || baseId === revisedId}
                onClick={() => runComparison()}
              >
                {comparing ? 'Comparing…' : 'Compare Selected Versions (0.05 ALGO)'}
              </button>

              {recoverableSessionId && (
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={comparing}
                  onClick={() =>
                    runComparison({ paymentSessionId: recoverableSessionId })
                  }
                >
                  Retry Paid Comparison (Free Recovery)
                </button>
              )}
            </div>
          </>
        )}

        {comparisons.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mt-4">
            <span className="text-xs text-muted">Saved comparisons:</span>
            {comparisons.map(c => (
              <button
                key={c.id}
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setActiveComparison(JSON.parse(c.comparisonJson))}
              >
                {c.baseVersion.versionLabel} → {c.revisedVersion.versionLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Comparison Results */}
      {activeComparison && (
        <div className="flex-col gap-4">
          <div className="card">
            <h3 className="mb-2" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Revision Summary: {activeComparison.baseVersionLabel} →{' '}
              {activeComparison.revisedVersionLabel}
            </h3>
            <p className="text-sm text-2 mb-2">
              {activeComparison.overallChangeSummary}
            </p>
            <div className="alert alert-info text-xs">
              <strong>Amendment Incorporation Check:</strong>{' '}
              {activeComparison.amendmentsIncorporatedSummary}
            </div>

            <div className="grid-3 mt-4">
              <div className="card card-sm">
                <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                  PAYMENT CHANGES
                </div>
                <p className="text-xs text-2 mt-1">
                  {activeComparison.keyShifts.paymentTermsChanges}
                </p>
              </div>
              <div className="card card-sm">
                <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                  LIABILITY CHANGES
                </div>
                <p className="text-xs text-2 mt-1">
                  {activeComparison.keyShifts.liabilityChanges}
                </p>
              </div>
              <div className="card card-sm">
                <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                  OBLIGATIONS & DEADLINES
                </div>
                <p className="text-xs text-2 mt-1">
                  {activeComparison.keyShifts.obligationsAndDeadlinesChanges}
                </p>
              </div>
            </div>
          </div>

          {/* Risk Evolution */}
          <div className="card">
            <h3 className="mb-3 text-sm" style={{ fontWeight: 700 }}>
              Risk Evolution Across Versions
            </h3>
            <div className="flex-col gap-2">
              {activeComparison.riskEvolution.map((ev, idx) => (
                <div key={idx} className="clause-card">
                  <div className="clause-header">
                    <strong className="text-sm">{ev.riskTitle}</strong>
                    <span
                      className={`badge ${
                        ev.status === 'resolved' || ev.status === 'reduced'
                          ? 'badge-low'
                          : ev.status === 'increased' || ev.status === 'newly_introduced'
                            ? 'badge-critical'
                            : 'badge-medium'
                      }`}
                    >
                      {ev.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-2">{ev.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Modified Clauses Side-by-Side */}
          {activeComparison.modifiedClauses.length > 0 && (
            <div className="card">
              <h3 className="mb-3 text-sm" style={{ fontWeight: 700 }}>
                Modified Clauses (Side-by-Side Semantic Evaluation)
              </h3>
              <div className="flex-col gap-3">
                {activeComparison.modifiedClauses.map((mc, idx) => (
                  <div key={idx} className="card card-sm">
                    <div className="flex items-center justify-between mb-2">
                      <strong className="text-sm">{mc.title}</strong>
                      <span
                        className={`badge ${
                          mc.riskDirection === 'improved'
                            ? 'badge-low'
                            : mc.riskDirection === 'worsened'
                              ? 'badge-critical'
                              : 'badge-info'
                        }`}
                      >
                        {mc.riskDirection}
                      </span>
                    </div>
                    <div className="diff-grid mb-2">
                      <div className="diff-cell removed">
                        <div className="text-xs text-muted mb-1">Previous</div>
                        {mc.baseClause}
                      </div>
                      <div className="diff-cell added">
                        <div className="text-xs text-muted mb-1">Revised</div>
                        {mc.revisedClause}
                      </div>
                    </div>
                    <p className="text-xs text-2">
                      <strong>Practical Impact:</strong> {mc.practicalMeaningChange}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Structural Clause-by-Clause Diff */}
          {activeComparison.structuralDiff && (
            <div className="card">
              <h3 className="mb-2 text-sm" style={{ fontWeight: 700 }}>
                Document Clause Diff ({activeComparison.structuralDiff.stats.added} added,{' '}
                {activeComparison.structuralDiff.stats.removed} removed,{' '}
                {activeComparison.structuralDiff.stats.modified} modified)
              </h3>
              <div className="flex-col gap-2" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                {activeComparison.structuralDiff.blocks
                  .filter(b => b.kind !== 'unchanged')
                  .map(b => (
                    <div key={b.index} className="diff-grid">
                      <div
                        className={`diff-cell ${
                          b.kind === 'removed' || b.kind === 'modified' ? b.kind : ''
                        }`}
                      >
                        {b.baseText || '— (Not in previous version) —'}
                      </div>
                      <div
                        className={`diff-cell ${
                          b.kind === 'added' || b.kind === 'modified' ? b.kind : ''
                        }`}
                      >
                        {b.revisedText || '— (Removed in revised version) —'}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {challenge && (
        <PaywallModal
          challenge={challenge}
          algoAddress={algoAddress}
          connecting={connecting}
          title="Unlock Version Comparison"
          description="Discounted revision comparison via Algorand x402. Compares clauses side-by-side and evaluates whether risks were genuinely resolved."
          onPay={handlePayAndCompare}
          onCancel={() => setChallenge(null)}
          onConnectWallet={async () => {
            setConnecting(true);
            try {
              const addr = await connectPeraWallet();
              setAlgoAddress(addr);
            } finally {
              setConnecting(false);
            }
          }}
        />
      )}
    </div>
  );
}

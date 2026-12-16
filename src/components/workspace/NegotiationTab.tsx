'use client';

import { useState } from 'react';
import type {
  MissingProtection,
  NegotiationPackagePayload,
  RiskFinding,
} from '@/lib/types';

interface SavedNegotiation {
  id: string;
  title: string;
  packageJson: string;
  editedMarkdown: string | null;
  createdAt: string;
}

export default function NegotiationTab({
  workspaceId,
  reportId,
  risks,
  missingProtections,
  selectedRiskIds,
  selectedMissingIds,
  onToggleRisk,
  onToggleMissing,
  savedPackages,
  onPackageCreated,
}: {
  workspaceId: string;
  reportId?: string;
  risks: RiskFinding[];
  missingProtections: MissingProtection[];
  selectedRiskIds: string[];
  selectedMissingIds: string[];
  onToggleRisk: (id: string) => void;
  onToggleMissing: (id: string) => void;
  savedPackages: SavedNegotiation[];
  onPackageCreated: () => Promise<void> | void;
}) {
  const [generating, setGenerating] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState('');
  const [activePkg, setActivePkg] = useState<SavedNegotiation | null>(
    savedPackages[0] || null
  );
  const [editedText, setEditedText] = useState(
    savedPackages[0]?.editedMarkdown || ''
  );
  const [copied, setCopied] = useState(false);

  const selectAllCriticalAndHigh = () => {
    risks
      .filter(r => r.severity === 'critical' || r.severity === 'high')
      .forEach(r => {
        if (!selectedRiskIds.includes(r.id)) onToggleRisk(r.id);
      });
    missingProtections
      .filter(m => m.importance === 'essential')
      .forEach(m => {
        if (!selectedMissingIds.includes(m.id)) onToggleMissing(m.id);
      });
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError('');
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/negotiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId,
          riskIds: selectedRiskIds,
          missingIds: selectedMissingIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to draft negotiation package');
      setActivePkg(data.negotiationPackage);
      setEditedText(data.negotiationPackage.editedMarkdown || '');
      await onPackageCreated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!activePkg) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/negotiate`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: activePkg.id,
          editedMarkdown: editedText,
        }),
      });
      if (res.ok) {
        await onPackageCreated();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const downloadDraft = () => {
    const blob = new Blob([editedText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activePkg?.title || 'negotiation-package').replace(/[^a-z0-9-_]+/gi, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const parsedActive: NegotiationPackagePayload | null = activePkg
    ? (() => {
        try {
          return JSON.parse(activePkg.packageJson) as NegotiationPackagePayload;
        } catch {
          return null;
        }
      })()
    : null;

  return (
    <div className="flex-col gap-4">
      <div className="card">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              Contract Negotiation Assistant
            </h3>
            <p className="text-xs text-muted">
              Select risky clauses and missing protections to draft classified replacement clauses, supporting reasons, fallback positions, questions, and an editable negotiation email.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={selectAllCriticalAndHigh}
          >
            Select All Critical / High & Essential Gaps
          </button>
        </div>

        <div className="grid-2 mb-4">
          <div>
            <div className="text-xs text-muted mb-2" style={{ fontWeight: 700 }}>
              RISKY CLAUSES ({selectedRiskIds.length} selected)
            </div>
            <div className="flex-col gap-2" style={{ maxHeight: '220px', overflowY: 'auto' }}>
              {risks.map(r => (
                <label
                  key={r.id}
                  className="flex items-center gap-2 text-xs"
                  style={{
                    padding: '0.5rem',
                    borderRadius: '0.45rem',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedRiskIds.includes(r.id)}
                    onChange={() => onToggleRisk(r.id)}
                  />
                  <span className={`badge badge-${r.severity}`}>{r.severity}</span>
                  <span>{r.title}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs text-muted mb-2" style={{ fontWeight: 700 }}>
              MISSING PROTECTIONS ({selectedMissingIds.length} selected)
            </div>
            <div className="flex-col gap-2" style={{ maxHeight: '220px', overflowY: 'auto' }}>
              {missingProtections.length === 0 ? (
                <p className="text-xs text-muted">No missing protections flagged.</p>
              ) : (
                missingProtections.map(m => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 text-xs"
                    style={{
                      padding: '0.5rem',
                      borderRadius: '0.45rem',
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid var(--border)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedMissingIds.includes(m.id)}
                      onChange={() => onToggleMissing(m.id)}
                    />
                    <span
                      className={`badge ${
                        m.importance === 'essential' ? 'badge-high' : 'badge-medium'
                      }`}
                    >
                      {m.importance}
                    </span>
                    <span>{m.title}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        {error && <p className="form-error mb-3">{error}</p>}

        <button
          type="button"
          className="btn btn-primary"
          disabled={
            generating ||
            (selectedRiskIds.length === 0 && selectedMissingIds.length === 0)
          }
          onClick={handleGenerate}
        >
          {generating ? (
            <>
              <span className="spinner" /> Drafting Negotiation Package…
            </>
          ) : (
            'Generate Negotiation Drafts & Email'
          )}
        </button>

        <div className="alert alert-info mt-3 text-xs">
          Human-in-the-loop safeguard: ContractGuard never sends emails, edits binding agreements, or accepts terms automatically. Review and customize every line below before sending.
        </div>
      </div>

      {/* Saved Draft History Selector */}
      {savedPackages.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <strong className="text-sm">Negotiation Drafts:</strong>
              {savedPackages.map(pkg => (
                <button
                  key={pkg.id}
                  type="button"
                  className={`btn btn-sm ${
                    activePkg?.id === pkg.id ? 'btn-primary' : 'btn-ghost'
                  }`}
                  onClick={() => {
                    setActivePkg(pkg);
                    setEditedText(pkg.editedMarkdown || '');
                  }}
                >
                  {pkg.title}
                </button>
              ))}
            </div>
          </div>

          {parsedActive && (
            <div className="flex-col gap-3 mb-4">
              <div className="alert alert-info text-sm">
                <strong>Consolidated Summary:</strong> {parsedActive.consolidatedSummary}
              </div>

              {parsedActive.items.map((item, idx) => (
                <div key={idx} className="clause-card">
                  <div className="clause-header">
                    <strong>{item.title}</strong>
                    <span
                      className={`badge ${
                        item.classification === 'essential'
                          ? 'badge-critical'
                          : item.classification === 'strongly_recommended'
                            ? 'badge-high'
                            : 'badge-medium'
                      }`}
                    >
                      {item.classification.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-muted mb-2">
                    <strong>Why:</strong> {item.supportingReason}
                  </p>
                  <div className="clause-text-box" style={{ paddingRight: '1rem' }}>
                    {item.suggestedReplacementClause}
                  </div>
                  <p className="text-xs text-2 mb-1">
                    <strong>Fallback Position:</strong> {item.fallbackPosition}
                  </p>
                  {item.questionsForCounterparty.length > 0 && (
                    <div className="text-xs text-muted">
                      <strong>Questions to ask:</strong>{' '}
                      {item.questionsForCounterparty.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Editable Full Draft */}
          <div className="form-group">
            <label className="form-label">
              Editable Communication, Redline Requests & Memo (Markdown)
            </label>
            <textarea
              className="form-input font-mono"
              style={{ minHeight: '280px', fontSize: '0.82rem' }}
              value={editedText}
              onChange={e => setEditedText(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSaveEdit}
              disabled={savingEdit}
            >
              {savingEdit ? 'Saving…' : 'Save Custom Edits'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(editedText);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? '✓ Copied to Clipboard' : 'Copy Edited Text'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={downloadDraft}
            >
              Export .md
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import type { MissingProtection, RiskFinding, SeverityLevel } from '@/lib/types';

export function RisksTab({
  risks,
  selectedRiskIds,
  onToggleSelectRisk,
  onSendToNegotiation,
  isTender,
}: {
  risks: RiskFinding[];
  selectedRiskIds: string[];
  onToggleSelectRisk: (id: string) => void;
  onSendToNegotiation?: () => void;
  isTender?: boolean;
}) {
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = risks.filter(
    r => severityFilter === 'all' || r.severity === severityFilter
  );

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="flex-col gap-4">
      <div className="card card-sm flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted">Filter severity:</span>
          {(['all', 'critical', 'high', 'medium', 'low', 'informational'] as const).map(
            sev => (
              <button
                key={sev}
                type="button"
                className={`btn btn-sm ${
                  severityFilter === sev ? 'btn-primary' : 'btn-ghost'
                }`}
                onClick={() => setSeverityFilter(sev)}
              >
                {sev === 'all' ? `All (${risks.length})` : sev.toUpperCase()}
              </button>
            )
          )}
        </div>

        {onSendToNegotiation && !isTender && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={selectedRiskIds.length === 0}
            onClick={onSendToNegotiation}
          >
            Draft Amendments for Selected ({selectedRiskIds.length})
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div className="icon">✅</div>
          <h3>No Clauses Match This Filter</h3>
          <p className="text-sm text-muted">
            Check the Missing Protections tab for absent safeguards not written into the document.
          </p>
        </div>
      ) : (
        filtered.map(r => {
          const isSelected = selectedRiskIds.includes(r.id);
          return (
            <div key={r.id} className={`clause-card severity-${r.severity}`}>
              <div className="clause-header">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`badge badge-${r.severity}`}>{r.severity}</span>
                  <span className="badge">{r.categoryLabel}</span>
                  <span className="badge badge-info">
                    {r.clauseNature.replace(/_/g, ' ')}
                  </span>
                  {r.quoteVerification && (
                    <span
                      className={`badge ${
                        r.quoteVerification.verified ? 'badge-low' : 'badge-medium'
                      }`}
                      title={r.quoteVerification.note || ''}
                    >
                      {r.quoteVerification.verified
                        ? `Verified Quote (${r.quoteVerification.matchType})`
                        : 'Unverified Quote — Check Source'}
                    </span>
                  )}
                </div>

                {!isTender && (
                  <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelectRisk(r.id)}
                    />
                    Select for Negotiation
                  </label>
                )}
              </div>

              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                {r.title}
              </h3>

              <div className="text-xs text-muted mb-3">
                Reference: <strong>{r.clauseReference}</strong> · Page:{' '}
                <strong>{r.pageReference}</strong> · Affected Party:{' '}
                <strong>{r.affectedParty}</strong> · Priority:{' '}
                <strong>{r.negotiationPriority.replace(/_/g, ' ')}</strong> · Confidence:{' '}
                <strong>{r.confidence}</strong>
              </div>

              {r.exactClause && (
                <div className="clause-text-box">
                  &ldquo;{r.exactClause}&rdquo;
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => copyText(`${r.id}-q`, r.exactClause)}
                  >
                    {copiedId === `${r.id}-q` ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              <div className="grid-2 text-sm">
                <div>
                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    PLAIN-LANGUAGE EXPLANATION
                  </div>
                  <p className="text-2 mb-2">{r.plainExplanation}</p>

                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    WHY THIS IS RISKY
                  </div>
                  <p className="text-2 mb-2">{r.whyRisky}</p>
                </div>

                <div>
                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    PRACTICAL CONSEQUENCES & IMPACT
                  </div>
                  <p className="text-2 mb-1">{r.realWorldConsequences}</p>
                  <p className="text-xs text-muted mb-2">{r.financialOperationalImpact}</p>

                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    RECOMMENDED ACTION
                  </div>
                  <p className="text-2">{r.recommendedAction}</p>
                </div>
              </div>

              {r.suggestedAmendment && (
                <div className="mt-3">
                  <div className="text-xs" style={{ color: '#6ee7b7', fontWeight: 700, marginBottom: '0.35rem' }}>
                    SUGGESTED AMENDMENT / ALTERNATIVE CLAUSE
                  </div>
                  <div
                    className="clause-text-box"
                    style={{ borderColor: 'rgba(16,185,129,0.35)', marginBottom: 0 }}
                  >
                    {r.suggestedAmendment}
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => copyText(`${r.id}-alt`, r.suggestedAmendment)}
                    >
                      {copiedId === `${r.id}-alt` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

export function MissingProtectionsTab({
  missingProtections,
  selectedMissingIds,
  onToggleSelectMissing,
  onSendToNegotiation,
  isTender,
}: {
  missingProtections: MissingProtection[];
  selectedMissingIds: string[];
  onToggleSelectMissing: (id: string) => void;
  onSendToNegotiation?: () => void;
  isTender?: boolean;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyProvision = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="flex-col gap-4">
      <div className="card card-sm flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="text-sm" style={{ fontWeight: 700 }}>
            Missing Protections ({missingProtections.length})
          </h3>
          <p className="text-xs text-muted">
            Important safeguards absent or insufficiently defined for your contract type and role. Absent clauses are tracked here separately from existing risky clauses.
          </p>
        </div>

        {onSendToNegotiation && !isTender && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={selectedMissingIds.length === 0}
            onClick={onSendToNegotiation}
          >
            Add Selected to Negotiation ({selectedMissingIds.length})
          </button>
        )}
      </div>

      {missingProtections.length === 0 ? (
        <div className="card empty-state">
          <div className="icon">🛡️</div>
          <h3>No Major Missing Protections Flagged</h3>
          <p className="text-sm text-muted">
            Standard safeguards expected for this contract type appear present in the reviewed text.
          </p>
        </div>
      ) : (
        missingProtections.map(m => {
          const isSelected = selectedMissingIds.includes(m.id);
          return (
            <div
              key={m.id}
              className={`clause-card ${
                m.importance === 'essential' ? 'severity-high' : 'severity-medium'
              }`}
            >
              <div className="clause-header">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`badge ${
                      m.importance === 'essential' ? 'badge-high' : 'badge-medium'
                    }`}
                  >
                    {m.importance === 'essential' ? 'Essential Protection' : 'Optional Protection'}
                  </span>
                  {m.legalReviewAdvisable && (
                    <span className="badge badge-info">Legal Review Advisable</span>
                  )}
                </div>

                {!isTender && (
                  <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelectMissing(m.id)}
                    />
                    Include in Negotiation
                  </label>
                )}
              </div>

              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                {m.title}
              </h3>

              <div className="grid-2 text-sm mb-3">
                <div>
                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    WHAT IS MISSING
                  </div>
                  <p className="text-2 mb-2">{m.whatIsMissing}</p>
                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    WHY IT MATTERS
                  </div>
                  <p className="text-2">{m.whyItMatters}</p>
                </div>
                <div>
                  <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                    POTENTIAL CONSEQUENCES
                  </div>
                  <p className="text-2">{m.potentialConsequences}</p>
                </div>
              </div>

              {m.recommendedProvision && (
                <div>
                  <div className="text-xs" style={{ color: '#6ee7b7', fontWeight: 700, marginBottom: '0.35rem' }}>
                    RECOMMENDED PROVISION TO REQUEST
                  </div>
                  <div
                    className="clause-text-box"
                    style={{ borderColor: 'rgba(16,185,129,0.35)', marginBottom: 0 }}
                  >
                    {m.recommendedProvision}
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => copyProvision(m.id, m.recommendedProvision)}
                    >
                      {copiedId === m.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import type {
  BusinessProfile,
  FullAnalysisPayload,
  TenderMatchStatus,
} from '@/lib/types';

export interface ChecklistItemRow {
  id: string;
  category: string;
  requirementTitle: string;
  description: string;
  clauseReference: string | null;
  isMandatory: boolean;
  matchStatus: string;
  matchReason: string | null;
  isCompleted: boolean;
  notes: string | null;
}

function matchBadge(status: TenderMatchStatus | string) {
  switch (status) {
    case 'MEETS':
      return <span className="badge badge-low">Meets Requirement</span>;
    case 'DOES_NOT_MEET':
      return <span className="badge badge-critical">Does Not Meet</span>;
    case 'ADDITIONAL_INFO_REQUIRED':
      return <span className="badge badge-medium">Additional Info Required</span>;
    case 'NOT_APPLICABLE':
      return <span className="badge">Not Applicable</span>;
    default:
      return <span className="badge badge-info">Verification Required</span>;
  }
}

export default function TenderTab({
  workspaceId,
  payload,
  initialProfile,
  checklist,
  onUpdated,
  onGoToVersions,
}: {
  workspaceId: string;
  payload: FullAnalysisPayload;
  initialProfile: BusinessProfile | null;
  checklist: ChecklistItemRow[];
  onUpdated: () => Promise<void> | void;
  onGoToVersions: () => void;
}) {
  const ta = payload.tenderAnalysis;
  const [profile, setProfile] = useState<BusinessProfile>(
    initialProfile || {
      entityName: '',
      entityType: 'Private Limited / LLC',
      yearsInOperation: undefined,
      annualTurnover: '',
      netWorth: '',
      registrations: [],
      certifications: [],
      pastProjectSummary: '',
      maxSingleProjectValue: '',
      keyPersonnelSummary: '',
      blacklistedOrDebarred: false,
    }
  );
  const [regInput, setRegInput] = useState(
    (initialProfile?.registrations || []).join(', ')
  );
  const [certInput, setCertInput] = useState(
    (initialProfile?.certifications || []).join(', ')
  );
  const [saveAsDefault, setSaveAsDefault] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState('');
  const [savingItem, setSavingItem] = useState<string | null>(null);
  const [copiedClarification, setCopiedClarification] = useState(false);

  if (!ta) {
    return (
      <div className="card">
        <p className="text-sm text-muted">
          Tender analysis metadata is not present in this report.
        </p>
      </div>
    );
  }

  const handleEvaluateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvaluating(true);
    setError('');
    try {
      const cleaned: BusinessProfile = {
        ...profile,
        registrations: regInput
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
        certifications: certInput
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
      };
      const res = await fetch(`/api/workspaces/${workspaceId}/tender`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessProfile: cleaned, saveAsDefault }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eligibility evaluation failed');
      await onUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Evaluation failed');
    } finally {
      setEvaluating(false);
    }
  };

  const toggleChecklist = async (item: ChecklistItemRow) => {
    setSavingItem(item.id);
    try {
      await fetch(`/api/workspaces/${workspaceId}/tender`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: item.id,
          isCompleted: !item.isCompleted,
        }),
      });
      await onUpdated();
    } finally {
      setSavingItem(null);
    }
  };

  const completedCount = checklist.filter(i => i.isCompleted).length;
  const eligibilityBadgeClass =
    ta.overallEligibility === 'POTENTIALLY_ELIGIBLE'
      ? 'badge-low'
      : ta.overallEligibility === 'POTENTIALLY_INELIGIBLE'
        ? 'badge-critical'
        : 'badge-medium';

  const clarificationText = ta.clarifiableConditions
    .map(
      (c, i) =>
        `${i + 1}. Topic: ${c.topic} (Ref: ${c.clauseReference})\n   Ambiguity: ${c.ambiguityOrQuestion}\n   Clarification Requested: ${c.suggestedClarificationQuestion}`
    )
    .join('\n\n');

  const overviewRows = [
    ['Issuing Authority', ta.tenderOverview.issuingAuthority],
    ['Tender Reference', ta.tenderOverview.tenderTitleAndRef],
    ['Estimated Value', ta.tenderOverview.estimatedValue],
    ['Minimum Turnover', ta.tenderOverview.minimumTurnover],
    ['Required Experience', ta.tenderOverview.requiredExperience],
    ['Bid Security / EMD', ta.tenderOverview.bidSecurityEmd],
    ['Performance Guarantee', ta.tenderOverview.performanceGuarantee],
    ['Mandatory Registrations', ta.tenderOverview.mandatoryRegistrations],
    ['Required Certificates', ta.tenderOverview.requiredCertificates],
    ['Technical Bid Conditions', ta.tenderOverview.technicalBidConditions],
    ['Financial Bid Conditions', ta.tenderOverview.financialBidConditions],
    ['Pre-Bid Meeting', ta.tenderOverview.preBidMeetingDetails],
    ['Clarification Deadline', ta.tenderOverview.clarificationDeadline],
    ['Submission Deadline', ta.tenderOverview.submissionDeadline],
  ] as const;

  return (
    <div className="flex-col gap-4">
      {/* Preliminary Eligibility Banner */}
      <div className="card">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              Tender Eligibility & Compliance Assessment
            </h3>
            <span className={`badge ${eligibilityBadgeClass}`}>
              {ta.overallEligibility.replace(/_/g, ' ')}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onGoToVersions}
          >
            + Upload Corrigendum / Addendum
          </button>
        </div>
        <p className="text-sm text-2">{ta.eligibilitySummary}</p>
        <div className="alert alert-info mt-3 text-xs">
          Tender rules are non-negotiable qualification gates unless revised by official corrigendum. ContractGuard never recommends bypassing mandatory conditions or misrepresenting applicant qualifications.
        </div>
      </div>

      {/* Tender Overview Parameters */}
      <div className="card">
        <h3 className="mb-3" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Extracted Tender Specifications & Deadlines
        </h3>
        <div className="grid-2">
          {overviewRows.map(([label, field]) => (
            <div
              key={label}
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: '0.5rem',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs text-muted" style={{ fontWeight: 700 }}>
                  {label}
                </span>
                <span className="badge">{field.status}</span>
              </div>
              <div className="text-sm text-2">{field.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Business Profile Benchmark Form */}
      <form className="card" onSubmit={handleEvaluateProfile}>
        <h3 className="mb-1" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Applicant Business Profile Matcher
        </h3>
        <p className="text-xs text-muted mb-4">
          Supply your company qualifications to benchmark against every mandatory requirement (free re-evaluation on an already analyzed tender).
        </p>

        <div className="grid-3">
          <div className="form-group">
            <label className="form-label">Legal Entity Name *</label>
            <input
              className="form-input"
              required
              value={profile.entityName}
              onChange={e => setProfile({ ...profile, entityName: e.target.value })}
              placeholder="Acme Infrastructure Pvt Ltd"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Entity Type</label>
            <input
              className="form-input"
              value={profile.entityType}
              onChange={e => setProfile({ ...profile, entityType: e.target.value })}
              placeholder="Private Limited / MSME / LLP / JV"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Years in Operation</label>
            <input
              type="number"
              min={0}
              className="form-input"
              value={profile.yearsInOperation ?? ''}
              onChange={e =>
                setProfile({
                  ...profile,
                  yearsInOperation: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="e.g. 6"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Average Annual Turnover</label>
            <input
              className="form-input"
              value={profile.annualTurnover || ''}
              onChange={e => setProfile({ ...profile, annualTurnover: e.target.value })}
              placeholder="e.g. $2.5M / INR 15 Cr (FY 23-25)"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Net Worth / Solvency</label>
            <input
              className="form-input"
              value={profile.netWorth || ''}
              onChange={e => setProfile({ ...profile, netWorth: e.target.value })}
              placeholder="e.g. Positive $900k"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Largest Single Completed Project</label>
            <input
              className="form-input"
              value={profile.maxSingleProjectValue || ''}
              onChange={e =>
                setProfile({ ...profile, maxSingleProjectValue: e.target.value })
              }
              placeholder="e.g. $1.2M Municipal IT Rollout"
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label className="form-label">Registrations (comma-separated)</label>
            <input
              className="form-input"
              value={regInput}
              onChange={e => setRegInput(e.target.value)}
              placeholder="GST, PAN, MSME/Udyam, EPFO, ESIC, GeM"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Certifications (comma-separated)</label>
            <input
              className="form-input"
              value={certInput}
              onChange={e => setCertInput(e.target.value)}
              placeholder="ISO 9001, ISO 27001, CMMI Level 3"
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Relevant Past Experience & Key Personnel</label>
          <textarea
            className="form-input"
            style={{ minHeight: '85px' }}
            value={profile.pastProjectSummary}
            onChange={e =>
              setProfile({ ...profile, pastProjectSummary: e.target.value })
            }
            placeholder="Summarize completed projects, client sectors, durations, and certified staff."
          />
        </div>

        <div className="flex items-center gap-4 flex-wrap mb-3">
          <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={profile.blacklistedOrDebarred}
              onChange={e =>
                setProfile({ ...profile, blacklistedOrDebarred: e.target.checked })
              }
            />
            Currently blacklisted / debarred by any government or public agency
          </label>
          <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={saveAsDefault}
              onChange={e => setSaveAsDefault(e.target.checked)}
            />
            Save as my default Business Profile
          </label>
        </div>

        {error && <p className="form-error mb-3">{error}</p>}

        <button type="submit" className="btn btn-primary" disabled={evaluating}>
          {evaluating ? (
            <>
              <span className="spinner" /> Evaluating Eligibility…
            </>
          ) : (
            'Compare Business Profile Against Tender Requirements'
          )}
        </button>
      </form>

      {/* Requirement-by-Requirement Classification */}
      <div className="card">
        <h3 className="mb-3" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Qualification & Condition Matrix ({ta.requirements.length})
        </h3>
        <div className="flex-col gap-3">
          {ta.requirements.map(req => (
            <div key={req.id} className="clause-card">
              <div className="clause-header">
                <div className="flex items-center gap-2 flex-wrap">
                  {matchBadge(req.matchStatus)}
                  <span className="badge">{req.requirementKind.replace(/_/g, ' ')}</span>
                  <span className="badge">{req.category}</span>
                  {req.isMandatory && <span className="badge badge-critical">Mandatory</span>}
                </div>
                <span className="text-xs text-muted">Ref: {req.clauseReference}</span>
              </div>
              <strong className="text-sm">{req.title}</strong>
              <p className="text-xs text-2 mt-1">
                <strong>Threshold:</strong> {req.thresholdOrMetric}
              </p>
              <p className="text-xs text-2 mt-1">{req.description}</p>
              <p className="text-xs text-muted mt-1">
                <strong>Assessment:</strong> {req.matchRationale}
              </p>
              {req.disqualificationRisk && (
                <p className="text-xs mt-1" style={{ color: '#fca5a5' }}>
                  <strong>Disqualification Risk:</strong> {req.disqualificationRisk}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Submission Document Checklist */}
      <div className="card">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Mandatory Submission Checklist ({completedCount}/{checklist.length} ready)
            </h3>
            <p className="text-xs text-muted">
              Track certificates, EMD instruments, annexures, and forms required before bid submission.
            </p>
          </div>
        </div>

        {checklist.length === 0 ? (
          <p className="text-xs text-muted">No submission checklist items extracted.</p>
        ) : (
          <div className="flex-col gap-2">
            {checklist.map(item => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3"
                style={{
                  padding: '0.7rem 0.9rem',
                  borderRadius: '0.55rem',
                  background: item.isCompleted
                    ? 'rgba(16,185,129,0.08)'
                    : 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border)',
                }}
              >
                <label className="flex items-start gap-3" style={{ cursor: 'pointer', flex: 1 }}>
                  <input
                    type="checkbox"
                    checked={item.isCompleted}
                    disabled={savingItem === item.id}
                    onChange={() => toggleChecklist(item)}
                    style={{ marginTop: '0.25rem' }}
                  />
                  <div>
                    <div
                      className="text-sm"
                      style={{
                        fontWeight: 600,
                        textDecoration: item.isCompleted ? 'line-through' : 'none',
                      }}
                    >
                      {item.requirementTitle}
                      {item.isMandatory && (
                        <span className="badge badge-critical" style={{ marginLeft: '0.5rem' }}>
                          Mandatory
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-2">{item.description}</div>
                    {item.clauseReference && (
                      <div className="text-xs text-muted">Clause: {item.clauseReference}</div>
                    )}
                  </div>
                </label>
                {matchBadge(item.matchStatus)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Disqualification Traps, Post-Award Obligations & Pre-Bid Clarifications */}
      <div className="grid-2">
        <div className="card">
          <h3 className="mb-2 text-sm" style={{ fontWeight: 700 }}>
            Disqualification Conditions & Traps
          </h3>
          {ta.disqualificationConditions.length === 0 ? (
            <p className="text-xs text-muted">None specifically listed.</p>
          ) : (
            <ul style={{ paddingLeft: '1.1rem' }} className="text-xs text-2">
              {ta.disqualificationConditions.map((d, i) => (
                <li key={i} style={{ marginBottom: '0.4rem' }}>
                  <span className={`badge badge-${d.severity}`} style={{ marginRight: '0.35rem' }}>
                    {d.severity}
                  </span>
                  {d.condition} <span className="text-muted">({d.clauseReference})</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h3 className="mb-2 text-sm" style={{ fontWeight: 700 }}>
            Post-Award Obligations
          </h3>
          {ta.postAwardObligations.length === 0 ? (
            <p className="text-xs text-muted">None extracted.</p>
          ) : (
            <ul style={{ paddingLeft: '1.1rem' }} className="text-xs text-2">
              {ta.postAwardObligations.map((p, i) => (
                <li key={i} style={{ marginBottom: '0.45rem' }}>
                  <strong>{p.title}</strong> ({p.clauseReference}): {p.description}{' '}
                  <span className="text-muted">Impact: {p.penaltyOrImpact}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {ta.clarifiableConditions.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div>
              <h3 className="text-sm" style={{ fontWeight: 700 }}>
                Official Pre-Bid Clarification Questions
              </h3>
              <p className="text-xs text-muted">
                Raise these during the issuing authority&apos;s official clarification window before submitting a bid.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(clarificationText);
                setCopiedClarification(true);
                setTimeout(() => setCopiedClarification(false), 1800);
              }}
            >
              {copiedClarification ? '✓ Copied Questions' : 'Copy Pre-Bid Questions'}
            </button>
          </div>
          <div className="flex-col gap-2">
            {ta.clarifiableConditions.map((c, idx) => (
              <div
                key={idx}
                style={{
                  padding: '0.7rem',
                  borderRadius: '0.5rem',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="text-xs" style={{ fontWeight: 700 }}>
                  {c.topic} ({c.clauseReference})
                </div>
                <div className="text-xs text-muted mt-1">{c.ambiguityOrQuestion}</div>
                <div className="text-sm text-2 mt-1">
                  <strong>Suggested Query:</strong> {c.suggestedClarificationQuestion}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

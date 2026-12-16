'use client';

import {
  RECOMMENDATION_LABELS,
  type FullAnalysisPayload,
  type ProvenanceField,
} from '@/lib/types';

function ProvenancePill({ status }: { status: ProvenanceField['status'] }) {
  if (status === 'explicit') {
    return <span className="badge badge-low">Explicit in Document</span>;
  }
  if (status === 'inferred') {
    return <span className="badge badge-medium">Inferred</span>;
  }
  return <span className="badge">Not Specified</span>;
}

export default function OverviewTab({ payload }: { payload: FullAnalysisPayload }) {
  const { assessment, executiveSummary, completeness } = payload;
  const recMeta =
    RECOMMENDATION_LABELS[assessment.overallRecommendation] ||
    RECOMMENDATION_LABELS.CLARIFICATION_RECOMMENDED;

  const tierClass =
    assessment.overallRiskTier === 'INSUFFICIENT_INFO'
      ? 'insufficient'
      : assessment.overallRiskTier.toLowerCase();

  const summaryRows: Array<{ label: string; field: ProvenanceField }> = [
    { label: 'Contract Type & Purpose', field: executiveSummary.contractTypeAndPurpose },
    { label: 'Parties Involved', field: executiveSummary.partiesInvolved },
    { label: 'Effective & Expiry Dates', field: executiveSummary.effectiveAndExpiryDates },
    { label: 'Contract Value', field: executiveSummary.contractValue },
    { label: 'Payment Terms', field: executiveSummary.paymentTerms },
    { label: 'Scope of Work', field: executiveSummary.scopeOfWork },
    { label: 'Party Responsibilities', field: executiveSummary.partyResponsibilities },
    { label: 'Termination Conditions', field: executiveSummary.terminationConditions },
    { label: 'Notice Periods', field: executiveSummary.noticePeriods },
    { label: 'Renewal Conditions', field: executiveSummary.renewalConditions },
    { label: 'Financial Liabilities', field: executiveSummary.financialLiabilities },
    { label: 'Governing Law & Jurisdiction', field: executiveSummary.governingLawAndJurisdiction },
    { label: 'Major Restrictions', field: executiveSummary.majorRestrictions },
    { label: 'Important Deadlines', field: executiveSummary.importantDeadlines },
  ];

  return (
    <div className="flex-col gap-4">
      {/* Completeness Alert */}
      {completeness.warnings.length > 0 && (
        <div
          className={`alert ${
            completeness.status === 'UNREADABLE' ? 'alert-danger' : 'alert-warning'
          }`}
        >
          <div style={{ fontWeight: 700, marginBottom: '0.35rem' }}>
            Document Completeness Notice ({completeness.status.replace('_', ' ')})
          </div>
          <ul style={{ paddingLeft: '1.25rem' }}>
            {completeness.warnings.map((w, idx) => (
              <li key={idx} className="text-sm" style={{ marginBottom: '0.2rem' }}>
                {w.message}
                {w.details && w.details.length > 0 && (
                  <span className="text-xs text-muted"> ({w.details.join(', ')})</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Overall Assessment Card */}
      <div className="card">
        <div className="flex items-center gap-4 flex-wrap">
          <div className={`risk-score-ring ${tierClass}`}>
            {assessment.explainableScore !== null ? assessment.explainableScore : 'N/A'}
            <span className="risk-score-label">
              {assessment.overallRiskTier.replace('_', ' ')}
            </span>
          </div>

          <div style={{ flex: 1, minWidth: '250px' }}>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className={`badge badge-${recMeta.tone}`}>
                Overall Recommendation: {recMeta.label}
              </span>
              <span className="badge badge-info">
                Analysis Confidence: {assessment.analysisConfidence.toUpperCase()}
              </span>
              {assessment.criticalOverrideApplied && (
                <span className="badge badge-critical">
                  Critical Floor Applied (Anti-Averaging)
                </span>
              )}
            </div>

            <p className="text-sm text-2 mb-2">{assessment.confidenceReason}</p>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge badge-critical">
                Critical: {assessment.severityCounts.critical}
              </span>
              <span className="badge badge-high">
                High: {assessment.severityCounts.high}
              </span>
              <span className="badge badge-medium">
                Medium: {assessment.severityCounts.medium}
              </span>
              <span className="badge badge-low">
                Low: {assessment.severityCounts.low}
              </span>
              <span className="badge badge-informational">
                Info: {assessment.severityCounts.informational}
              </span>
              <span className="badge">
                Missing Protections: {payload.missingProtections.length}
              </span>
            </div>
          </div>
        </div>

        {/* Explainable Score Breakdown */}
        <div className="divider" />
        <div className="grid-2">
          <div>
            <h3 className="text-sm mb-2" style={{ fontWeight: 700 }}>
              How This Assessment Was Calculated
            </h3>
            <ul style={{ paddingLeft: '1.1rem' }} className="text-xs text-2">
              {assessment.scoreBreakdown.map((item, i) => (
                <li key={i} style={{ marginBottom: '0.25rem' }}>
                  {item}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted mt-2">{assessment.scoreDisclaimer}</p>
          </div>

          <div>
            <h3 className="text-sm mb-2" style={{ fontWeight: 700 }}>
              Category-Wise Risk Profile
            </h3>
            <div className="flex-col gap-2">
              {assessment.categoryAssessments.map(cat => (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-2 text-xs"
                  style={{
                    padding: '0.45rem 0.65rem',
                    borderRadius: '0.45rem',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <strong>{cat.label}</strong>
                    <div className="text-muted">{cat.summary}</div>
                  </div>
                  <span
                    className={`badge ${
                      cat.status === 'not_applicable'
                        ? ''
                        : `badge-${cat.status}`
                    }`}
                  >
                    {cat.status === 'not_applicable' ? 'N/A' : cat.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Most Significant Concerns */}
      {executiveSummary.mostSignificantConcerns.length > 0 && (
        <div className="card">
          <h3 className="mb-2" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
            Most Significant Concerns
          </h3>
          <ul style={{ paddingLeft: '1.25rem' }} className="text-sm text-2">
            {executiveSummary.mostSignificantConcerns.map((c, idx) => (
              <li key={idx} style={{ marginBottom: '0.35rem' }}>
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Executive Summary Table */}
      <div className="card">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              Plain-Language Executive Contract Summary
            </h3>
            <p className="text-xs text-muted">
              Distinguishes terms explicitly stated in the document from inferred context and missing fields.
            </p>
          </div>
        </div>

        <table className="history-table">
          <thead>
            <tr>
              <th style={{ width: '24%' }}>Contract Element</th>
              <th>Extracted Summary</th>
              <th style={{ width: '20%' }}>Source Basis</th>
            </tr>
          </thead>
          <tbody>
            {summaryRows.map(row => (
              <tr key={row.label}>
                <td style={{ fontWeight: 600 }}>{row.label}</td>
                <td className="text-2">{row.field.value}</td>
                <td>
                  <ProvenancePill status={row.field.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Responsible AI Disclaimer */}
      <div className="alert alert-info text-xs">
        <strong>Informational Decision Support Only:</strong> {payload.legalDisclaimer}
      </div>
    </div>
  );
}

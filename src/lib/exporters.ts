import {
  RECOMMENDATION_LABELS,
  type FullAnalysisPayload,
  type NegotiationPackagePayload,
  type TenderMatchStatus,
} from './types';

export interface ExportWorkspaceMeta {
  title: string;
  contractType: string;
  lifecycleStage: string;
  userPartyName?: string | null;
  userRole?: string | null;
  governingLaw?: string | null;
  jurisdiction?: string | null;
}

export function buildExecutiveSummaryMarkdown(
  workspace: ExportWorkspaceMeta,
  payload: FullAnalysisPayload
): string {
  const es = payload.executiveSummary;
  const rec =
    RECOMMENDATION_LABELS[payload.assessment.overallRecommendation]?.label ||
    payload.assessment.overallRecommendation;

  const lines: string[] = [
    `# Executive Contract Summary — ${workspace.title}`,
    ``,
    `- **Generated**: ${new Date(payload.generatedAt).toLocaleString()}`,
    `- **Contract Type**: ${workspace.contractType}`,
    `- **Represented Perspective**: ${workspace.userPartyName || 'User'} (${workspace.userRole || payload.context.userRole})`,
    `- **Lifecycle Stage**: ${workspace.lifecycleStage}`,
    `- **Overall Recommendation**: ${rec}`,
    `- **Risk Index**: ${payload.assessment.explainableScore !== null ? `${payload.assessment.explainableScore}/100 (${payload.assessment.overallRiskTier})` : 'Insufficient Information'}`,
    `- **Analysis Confidence**: ${payload.assessment.analysisConfidence.toUpperCase()} — ${payload.assessment.confidenceReason}`,
    ``,
    `## Key Contract Terms & Provenance`,
    ``,
    `| Area | Details | Source Basis |`,
    `|---|---|---|`,
    `| Type & Purpose | ${es.contractTypeAndPurpose.value} | ${es.contractTypeAndPurpose.status} |`,
    `| Parties | ${es.partiesInvolved.value} | ${es.partiesInvolved.status} |`,
    `| Effective & Expiry Dates | ${es.effectiveAndExpiryDates.value} | ${es.effectiveAndExpiryDates.status} |`,
    `| Contract Value | ${es.contractValue.value} | ${es.contractValue.status} |`,
    `| Payment Terms | ${es.paymentTerms.value} | ${es.paymentTerms.status} |`,
    `| Scope of Work | ${es.scopeOfWork.value} | ${es.scopeOfWork.status} |`,
    `| Responsibilities | ${es.partyResponsibilities.value} | ${es.partyResponsibilities.status} |`,
    `| Termination | ${es.terminationConditions.value} | ${es.terminationConditions.status} |`,
    `| Notice Periods | ${es.noticePeriods.value} | ${es.noticePeriods.status} |`,
    `| Renewal Conditions | ${es.renewalConditions.value} | ${es.renewalConditions.status} |`,
    `| Financial Liabilities | ${es.financialLiabilities.value} | ${es.financialLiabilities.status} |`,
    `| Governing Law & Jurisdiction | ${es.governingLawAndJurisdiction.value} | ${es.governingLawAndJurisdiction.status} |`,
    `| Major Restrictions | ${es.majorRestrictions.value} | ${es.majorRestrictions.status} |`,
    `| Important Deadlines | ${es.importantDeadlines.value} | ${es.importantDeadlines.status} |`,
    ``,
    `## Most Significant Concerns`,
    ...(es.mostSignificantConcerns.length > 0
      ? es.mostSignificantConcerns.map(c => `- ${c}`)
      : ['- None flagged']),
    ``,
    `> ${payload.legalDisclaimer}`,
  ];

  return lines.join('\n');
}

export function buildComprehensiveReportMarkdown(
  workspace: ExportWorkspaceMeta,
  payload: FullAnalysisPayload
): string {
  const summary = buildExecutiveSummaryMarkdown(workspace, payload);

  const categoryRows = payload.assessment.categoryAssessments.map(
    c => `| ${c.label} | ${c.status.toUpperCase()} | ${c.findingCount} | ${c.summary} |`
  );

  const riskBlocks = payload.risks.map((r, i) => [
    `### ${i + 1}. [${r.severity.toUpperCase()}] ${r.title}`,
    `- **Category**: ${r.categoryLabel} · **Nature**: ${r.clauseNature.replace(/_/g, ' ')}`,
    `- **Reference**: ${r.clauseReference} (${r.pageReference}) · **Affected Party**: ${r.affectedParty}`,
    `- **Negotiation Priority**: ${r.negotiationPriority} · **Confidence**: ${r.confidence} · **Quote Verified**: ${r.quoteVerification?.verified ? `Yes (${r.quoteVerification.matchType})` : 'Unverified'}`,
    ``,
    `> "${r.exactClause}"`,
    ``,
    `- **Plain Explanation**: ${r.plainExplanation}`,
    `- **Why Risky**: ${r.whyRisky}`,
    `- **Real-World Consequences**: ${r.realWorldConsequences}`,
    `- **Financial / Operational Impact**: ${r.financialOperationalImpact}`,
    `- **Recommended Action**: ${r.recommendedAction}`,
    `- **Suggested Amendment**: ${r.suggestedAmendment}`,
    ``,
  ].join('\n'));

  const missingBlocks = payload.missingProtections.map((m, i) => [
    `### ${i + 1}. [${m.importance.toUpperCase()}] ${m.title}`,
    `- **What Is Missing**: ${m.whatIsMissing}`,
    `- **Why It Matters**: ${m.whyItMatters}`,
    `- **Potential Consequences**: ${m.potentialConsequences}`,
    `- **Legal Review Advisable**: ${m.legalReviewAdvisable ? 'Yes' : 'No'}`,
    `- **Recommended Provision**: ${m.recommendedProvision}`,
    ``,
  ].join('\n'));

  const ap = payload.actionPlan;

  return [
    summary,
    ``,
    `## Category Risk Breakdown`,
    `| Risk Area | Rating | Findings | Summary |`,
    `|---|---|---|---|`,
    ...categoryRows,
    ``,
    `### Score Explanation`,
    ...payload.assessment.scoreBreakdown.map(b => `- ${b}`),
    ``,
    `## Detailed Risk Findings (${payload.risks.length})`,
    ...(riskBlocks.length > 0 ? riskBlocks : ['No risky clauses identified.']),
    ``,
    `## Missing Protections (${payload.missingProtections.length})`,
    ...(missingBlocks.length > 0 ? missingBlocks : ['No missing protections flagged.']),
    ``,
    `## Action-Oriented Decision Support`,
    `- **Rationale**: ${ap.decisionRationale}`,
    `### Critical Issues to Resolve`,
    ...(ap.criticalIssuesToResolve.length ? ap.criticalIssuesToResolve.map(x => `- ${x}`) : ['- None']),
    `### Terms to Negotiate`,
    ...(ap.termsToNegotiate.length ? ap.termsToNegotiate.map(x => `- ${x}`) : ['- None']),
    `### Information to Clarify`,
    ...(ap.informationToClarify.length ? ap.informationToClarify.map(x => `- ${x}`) : ['- None']),
    `### Obligations to Verify`,
    ...(ap.obligationsToVerify.length ? ap.obligationsToVerify.map(x => `- ${x}`) : ['- None']),
    `### Terms to Acknowledge`,
    ...(ap.termsToAcknowledge.length ? ap.termsToAcknowledge.map(x => `- ${x}`) : ['- None']),
    `### Issues Requiring Professional Legal Review`,
    ...(ap.issuesRequiringLegalReview.length ? ap.issuesRequiringLegalReview.map(x => `- ${x}`) : ['- None']),
  ].join('\n');
}

export function buildNegotiationPackageMarkdown(
  workspace: ExportWorkspaceMeta,
  pkg: NegotiationPackagePayload,
  editedMarkdown?: string | null
): string {
  if (editedMarkdown && editedMarkdown.trim()) {
    return editedMarkdown;
  }

  const lines: string[] = [
    `# ${pkg.title} — ${workspace.title}`,
    `Mode: ${pkg.mode === 'TENDER_CLARIFICATION' ? 'Pre-Bid Clarification Request' : 'Contract Negotiation Package'}`,
    ``,
    `## Consolidated Summary`,
    pkg.consolidatedSummary,
    ``,
    `## Itemized Proposals`,
    ...pkg.items.map((item, i) => [
      `### ${i + 1}. [${item.classification.toUpperCase()}] ${item.title}`,
      `- **Current Clause / Gap**: ${item.originalClauseOrGap}`,
      `- **Proposed Language**: ${item.suggestedReplacementClause}`,
      `- **Supporting Rationale**: ${item.supportingReason}`,
      `- **Fallback Position**: ${item.fallbackPosition}`,
      `- **Questions for Counterparty**:`,
      ...item.questionsForCounterparty.map(q => `  - ${q}`),
      ``,
    ].join('\n')),
    `## Draft Communication / Email`,
    pkg.negotiationEmailDraft,
    ``,
    `## Formal Amendment / Clarification Memo`,
    pkg.amendmentRequestMemo,
    ``,
    `> ${pkg.disclaimer}`,
  ];

  return lines.join('\n');
}

export function buildTenderChecklistMarkdown(
  workspace: ExportWorkspaceMeta,
  payload: FullAnalysisPayload,
  checklist: Array<{
    category: string;
    requirementTitle: string;
    description: string;
    clauseReference?: string | null;
    isMandatory: boolean;
    matchStatus: TenderMatchStatus | string;
    matchReason?: string | null;
    isCompleted: boolean;
    notes?: string | null;
  }>
): string {
  const ta = payload.tenderAnalysis;
  const lines: string[] = [
    `# Tender Eligibility & Submission Checklist — ${workspace.title}`,
    ``,
    `- **Preliminary Eligibility**: ${ta?.overallEligibility || 'ADDITIONAL_INFORMATION_REQUIRED'}`,
    `- **Summary**: ${ta?.eligibilitySummary || 'Not assessed'}`,
    `- **Submission Deadline**: ${ta?.tenderOverview.submissionDeadline.value || 'Not specified'}`,
    `- **Clarification Deadline**: ${ta?.tenderOverview.clarificationDeadline.value || 'Not specified'}`,
    `- **Bid Security / EMD**: ${ta?.tenderOverview.bidSecurityEmd.value || 'Not specified'}`,
    ``,
    `## Mandatory Document & Qualification Checklist`,
    ``,
    `| Done | Mandatory | Category | Requirement | Status | Clause | Notes |`,
    `|---|---|---|---|---|---|---|`,
    ...checklist.map(item =>
      `| ${item.isCompleted ? '[x]' : '[ ]'} | ${item.isMandatory ? 'Yes' : 'Optional'} | ${item.category} | ${item.requirementTitle} | ${item.matchStatus} | ${item.clauseReference || '—'} | ${item.notes || item.matchReason || '—'} |`
    ),
    ``,
    `> ${payload.legalDisclaimer}`,
  ];

  return lines.join('\n');
}

function escapeICS(text: string): string {
  return (text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatICSDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function buildObligationsICS(
  workspaceTitle: string,
  obligations: Array<{
    id: string;
    title: string;
    description: string;
    dueDate: Date | string | null;
    status: string;
    clauseReference?: string | null;
    reminderDaysBefore: number;
    reminderEnabled: boolean;
  }>
): string {
  const dated = obligations.filter(
    o => o.dueDate && o.status !== 'DISMISSED' && o.status !== 'COMPLETED'
  );

  const events = dated.map(o => {
    const dt = typeof o.dueDate === 'string' ? new Date(o.dueDate) : (o.dueDate as Date);
    const dtStr = formatICSDate(dt);
    const alarmBlock = o.reminderEnabled
      ? [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeICS(`ContractGuard Reminder: ${o.title} (${workspaceTitle})`)}`,
          `TRIGGER:-P${Math.max(0, o.reminderDaysBefore || 7)}D`,
          'END:VALARM',
        ].join('\r\n')
      : '';

    return [
      'BEGIN:VEVENT',
      `UID:contractguard-${o.id}@contractguard.local`,
      `DTSTAMP:${formatICSDate(new Date())}T000000Z`,
      `DTSTART;VALUE=DATE:${dtStr}`,
      `SUMMARY:${escapeICS(`[${workspaceTitle}] ${o.title}`)}`,
      `DESCRIPTION:${escapeICS(`${o.description}${o.clauseReference ? ` (Clause: ${o.clauseReference})` : ''}`)}`,
      alarmBlock,
      'END:VEVENT',
    ]
      .filter(Boolean)
      .join('\r\n');
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ContractGuard//Obligation Tracker//EN',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

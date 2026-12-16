import {
  CONTRACT_TYPES,
  type CategoryAssessment,
  type ConfidenceLevel,
  type ContractType,
  type DocumentCompletenessReport,
  type ExplainableAssessment,
  type MissingProtection,
  type OverallRecommendation,
  type RiskFinding,
  type SeverityLevel,
} from './types';

interface AssessmentInput {
  risks: RiskFinding[];
  missingProtections: MissingProtection[];
  completeness: DocumentCompletenessReport;
  contractType: ContractType;
  governingLawSpecified?: boolean;
  userRoleSpecified?: boolean;
  aiInsufficientInfo?: boolean;
  aiInsufficientReason?: string;
}

const SEVERITY_ORDER: Record<SeverityLevel, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  informational: 1,
};

function mapRiskCategoryToGroup(
  category: string
): CategoryAssessment['key'] {
  const c = category.toLowerCase();
  if (
    c.includes('payment') ||
    c.includes('penalt') ||
    c.includes('refund') ||
    c.includes('emd') ||
    c.includes('financial')
  ) {
    return 'financial';
  }
  if (
    c.includes('indemn') ||
    c.includes('liab') ||
    c.includes('warrant') ||
    c.includes('performance_guarantee')
  ) {
    return 'liability';
  }
  if (
    c.includes('terminat') ||
    c.includes('renewal') ||
    c.includes('auto_renewal') ||
    c.includes('automatic_renewal')
  ) {
    return 'termination';
  }
  if (c.includes('ip') || c.includes('intellectual')) {
    return 'intellectual_property';
  }
  if (
    c.includes('compliance') ||
    c.includes('data_protection') ||
    c.includes('governing_law') ||
    c.includes('jurisdiction') ||
    c.includes('dispute') ||
    c.includes('confidential')
  ) {
    return 'compliance';
  }
  return 'operational';
}

export function computeExplainableAssessment(
  input: AssessmentInput
): ExplainableAssessment {
  const {
    risks,
    missingProtections,
    completeness,
    contractType,
    governingLawSpecified = true,
    userRoleSpecified = true,
    aiInsufficientInfo = false,
    aiInsufficientReason,
  } = input;

  const severityCounts: Record<SeverityLevel, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    informational: 0,
  };

  for (const r of risks) {
    const sev = r.severity in severityCounts ? r.severity : 'medium';
    severityCounts[sev] += 1;
  }

  const relevantCategories = CONTRACT_TYPES[contractType]?.relevantRiskCategories || [];
  const relevantGroups = new Set<CategoryAssessment['key']>(
    relevantCategories.map(c => mapRiskCategoryToGroup(c))
  );
  // Core categories almost always relevant
  relevantGroups.add('financial');
  relevantGroups.add('operational');
  relevantGroups.add('compliance');

  const groupLabels: Record<CategoryAssessment['key'], string> = {
    financial: 'Financial Risk',
    liability: 'Liability & Indemnity Risk',
    operational: 'Operational & Scope Risk',
    termination: 'Termination & Lock-In Risk',
    compliance: 'Compliance & Legal Governance',
    intellectual_property: 'Intellectual Property Risk',
  };

  const categoryAssessments: CategoryAssessment[] = (
    Object.keys(groupLabels) as CategoryAssessment['key'][]
  ).map(key => {
    const groupRisks = risks.filter(r => mapRiskCategoryToGroup(r.category) === key);
    if (groupRisks.length === 0 && !relevantGroups.has(key)) {
      return {
        key,
        label: groupLabels[key],
        status: 'not_applicable',
        findingCount: 0,
        summary: 'Not a primary risk area for this contract type.',
      };
    }
    if (groupRisks.length === 0) {
      return {
        key,
        label: groupLabels[key],
        status: 'low',
        findingCount: 0,
        summary: 'No significant risks flagged in this area.',
      };
    }

    const worst = groupRisks.reduce((best, curr) =>
      SEVERITY_ORDER[curr.severity] > SEVERITY_ORDER[best.severity] ? curr : best
    );
    const status: CategoryAssessment['status'] =
      worst.severity === 'informational' ? 'low' : worst.severity;

    return {
      key,
      label: groupLabels[key],
      status,
      findingCount: groupRisks.length,
      summary: `${groupRisks.length} finding(s); highest severity: ${worst.severity.toUpperCase()} (${worst.title}).`,
    };
  });

  // Gate: Insufficient information
  if (!completeness.canAnalyze || aiInsufficientInfo) {
    return {
      overallRiskTier: 'INSUFFICIENT_INFO',
      overallRecommendation: 'INSUFFICIENT_INFORMATION',
      explainableScore: null,
      scoreDisclaimer:
        'No risk index assigned because the supplied document is unreadable, incomplete, or lacks essential core terms.',
      scoreBreakdown: [
        aiInsufficientReason ||
          completeness.warnings[0]?.message ||
          'Document could not be reliably assessed.',
      ],
      criticalOverrideApplied: false,
      analysisConfidence: 'low',
      confidenceReason:
        aiInsufficientReason ||
        'Document completeness check indicates missing or unreadable material.',
      completenessStatus: completeness.status,
      insufficientInformation: true,
      insufficientReason:
        aiInsufficientReason ||
        completeness.warnings.map(w => w.message).join(' '),
      severityCounts,
      categoryAssessments,
    };
  }

  // Transparent point accumulation (never averages critical risks away)
  const essentialMissing = missingProtections.filter(m => m.importance === 'essential').length;
  const optionalMissing = missingProtections.filter(m => m.importance === 'optional').length;
  const ambiguousCount = risks.filter(r => r.clauseNature === 'ambiguous').length;
  const questionableCount = risks.filter(
    r => r.clauseNature === 'potentially_legally_questionable'
  ).length;

  const breakdown: string[] = [];
  let rawScore = 0;

  if (severityCounts.critical > 0) {
    const pts = Math.min(60, severityCounts.critical * 32);
    rawScore += pts;
    breakdown.push(`+${pts} from ${severityCounts.critical} Critical risk finding(s)`);
  }
  if (severityCounts.high > 0) {
    const pts = Math.min(40, severityCounts.high * 15);
    rawScore += pts;
    breakdown.push(`+${pts} from ${severityCounts.high} High risk finding(s)`);
  }
  if (severityCounts.medium > 0) {
    const pts = Math.min(24, severityCounts.medium * 6);
    rawScore += pts;
    breakdown.push(`+${pts} from ${severityCounts.medium} Medium risk finding(s)`);
  }
  if (severityCounts.low > 0) {
    const pts = Math.min(8, severityCounts.low * 2);
    rawScore += pts;
    breakdown.push(`+${pts} from ${severityCounts.low} Low risk finding(s)`);
  }
  if (essentialMissing > 0) {
    const pts = Math.min(24, essentialMissing * 8);
    rawScore += pts;
    breakdown.push(`+${pts} from ${essentialMissing} Essential missing protection(s)`);
  }
  if (optionalMissing > 0) {
    const pts = Math.min(8, optionalMissing * 2);
    rawScore += pts;
    breakdown.push(`+${pts} from ${optionalMissing} Optional missing protection(s)`);
  }
  if (ambiguousCount > 0 || questionableCount > 0) {
    const pts = Math.min(12, ambiguousCount * 2 + questionableCount * 5);
    rawScore += pts;
    breakdown.push(
      `+${pts} from ${ambiguousCount} ambiguous and ${questionableCount} potentially questionable provision(s)`
    );
  }
  if (completeness.status === 'PARTIAL_WARNINGS') {
    rawScore += 6;
    breakdown.push('+6 due to partial document warnings / unuploaded references');
  }

  let criticalOverrideApplied = false;
  let finalScore = Math.min(100, rawScore);

  // Non-averaging rule: 1 Critical risk forces at least 78 regardless of how many low-risk clauses exist
  if (severityCounts.critical >= 1 && finalScore < 78) {
    finalScore = 78;
    criticalOverrideApplied = true;
    breakdown.push(
      'Critical Risk Floor Applied (min 78/100): A single Critical risk cannot be diluted by low-risk clauses.'
    );
  } else if (
    severityCounts.critical === 0 &&
    (severityCounts.high >= 2 || (severityCounts.high >= 1 && essentialMissing >= 2)) &&
    finalScore < 58
  ) {
    finalScore = 58;
    breakdown.push('High Risk Floor Applied (min 58/100) for multiple High risks / Essential gaps.');
  }

  let overallRiskTier: ExplainableAssessment['overallRiskTier'] = 'LOW';
  if (severityCounts.critical > 0 || finalScore >= 78) {
    overallRiskTier = 'CRITICAL';
  } else if (severityCounts.high > 0 || finalScore >= 55) {
    overallRiskTier = 'HIGH';
  } else if (severityCounts.medium > 0 || essentialMissing > 0 || finalScore >= 28) {
    overallRiskTier = 'MEDIUM';
  } else if (severityCounts.low > 0) {
    overallRiskTier = 'LOW';
  } else {
    overallRiskTier = 'INFORMATIONAL';
  }

  let overallRecommendation: OverallRecommendation = 'NO_MAJOR_ISSUES';
  if (severityCounts.critical >= 1 || questionableCount >= 1) {
    overallRecommendation = 'LEGAL_REVIEW_STRONGLY_RECOMMENDED';
  } else if (severityCounts.high >= 2 || (severityCounts.high >= 1 && essentialMissing >= 2)) {
    overallRecommendation = 'SIGNIFICANT_RISKS';
  } else if (severityCounts.high >= 1 || severityCounts.medium >= 1 || essentialMissing >= 1) {
    overallRecommendation = 'NEGOTIATION_RECOMMENDED';
  } else if (ambiguousCount > 0 || completeness.status === 'PARTIAL_WARNINGS') {
    overallRecommendation = 'CLARIFICATION_RECOMMENDED';
  }

  // Separate Analysis Confidence from Risk Severity
  const unverifiedQuotes = risks.filter(r => r.quoteVerification && !r.quoteVerification.verified).length;
  const confidenceIssues: string[] = [];
  let analysisConfidence: ConfidenceLevel = 'high';

  if (completeness.status === 'PARTIAL_WARNINGS') {
    analysisConfidence = 'medium';
    confidenceIssues.push('document has missing references or partial readability warnings');
  }
  if (!governingLawSpecified) {
    analysisConfidence = 'medium';
    confidenceIssues.push('governing law / jurisdiction is not explicitly specified');
  }
  if (!userRoleSpecified) {
    analysisConfidence = 'medium';
    confidenceIssues.push('represented party role was generic');
  }
  if (unverifiedQuotes > 0) {
    if (unverifiedQuotes >= Math.max(2, Math.ceil(risks.length / 2))) {
      analysisConfidence = 'low';
    } else if (analysisConfidence === 'high') {
      analysisConfidence = 'medium';
    }
    confidenceIssues.push(`${unverifiedQuotes} clause quote(s) could not be matched verbatim`);
  }

  const confidenceReason =
    confidenceIssues.length === 0
      ? 'High confidence: complete readable text, stated context, and verbatim-verified clause citations.'
      : `Confidence reduced (${analysisConfidence.toUpperCase()}): ${confidenceIssues.join('; ')}.`;

  return {
    overallRiskTier,
    overallRecommendation,
    explainableScore: finalScore,
    scoreDisclaimer:
      'Decision-support severity index derived transparently from detected risks, essential missing protections, and completeness — not a scientific or legal guarantee of safety.',
    scoreBreakdown: breakdown.length > 0 ? breakdown : ['0 risk points flagged in reviewed clauses.'],
    criticalOverrideApplied,
    analysisConfidence,
    confidenceReason,
    completenessStatus: completeness.status,
    insufficientInformation: false,
    severityCounts,
    categoryAssessments,
  };
}

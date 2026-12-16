import type {
  ClauseRisk,
} from './ai';
import type {
  ContractContextInput,
  DocumentCompletenessReport,
  FullAnalysisPayload,
  RiskFinding,
} from './types';
import { computeExplainableAssessment } from './risk-scoring';
import { inspectDocumentCompleteness } from './document-inspector';

export interface NormalizedReportView {
  id: string;
  contractName: string;
  contractText: string;
  textRetained: boolean;
  riskScore: number;
  schemaVersion: number;
  isLegacy: boolean;
  createdAt: string;
  workspaceId: string | null;
  versionId: string | null;
  payload: FullAnalysisPayload;
  receipt?: {
    txId: string;
    amount: number;
    asset: string;
    network: string;
    fromAddr: string | null;
    toAddr: string;
    createdAt: string;
  } | null;
}

export function normalizeReportRecord(report: {
  id: string;
  contractName: string;
  contractText: string;
  textRetained?: boolean;
  riskScore: number;
  analysisJson: string;
  schemaVersion?: number;
  contextJson?: string | null;
  workspaceId?: string | null;
  versionId?: string | null;
  createdAt: Date | string;
  receipt?: {
    txId: string;
    amount: number;
    asset: string;
    network?: string;
    fromAddr: string | null;
    toAddr: string;
    createdAt: Date | string;
  } | null;
}): NormalizedReportView {
  const createdAtISO =
    typeof report.createdAt === 'string'
      ? report.createdAt
      : report.createdAt.toISOString();

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(report.analysisJson || '[]');
  } catch {
    parsed = [];
  }

  if (
    (report.schemaVersion === 2 || (!Array.isArray(parsed) && parsed && typeof parsed === 'object' && 'schemaVersion' in parsed)) &&
    parsed &&
    typeof parsed === 'object'
  ) {
    const payload = parsed as FullAnalysisPayload;
    return {
      id: report.id,
      contractName: report.contractName,
      contractText: report.contractText,
      textRetained: report.textRetained ?? true,
      riskScore: report.riskScore,
      schemaVersion: 2,
      isLegacy: false,
      createdAt: createdAtISO,
      workspaceId: report.workspaceId ?? null,
      versionId: report.versionId ?? null,
      payload,
      receipt: report.receipt
        ? {
            txId: report.receipt.txId,
            amount: report.receipt.amount,
            asset: report.receipt.asset,
            network: report.receipt.network || 'algorand-testnet',
            fromAddr: report.receipt.fromAddr,
            toAddr: report.receipt.toAddr,
            createdAt:
              typeof report.receipt.createdAt === 'string'
                ? report.receipt.createdAt
                : report.receipt.createdAt.toISOString(),
          }
        : null,
    };
  }

  // Legacy v1 ClauseRisk[] normalization
  const legacyClauses: ClauseRisk[] = Array.isArray(parsed) ? parsed : [];
  const completeness: DocumentCompletenessReport = report.contractText
    ? inspectDocumentCompleteness(report.contractText)
    : {
        status: 'PARTIAL_WARNINGS',
        canAnalyze: true,
        wordCount: 0,
        charCount: 0,
        estimatedPages: 1,
        unreadablePages: [],
        missingPageNumbers: [],
        referencedExternalDocs: [],
        missingAnnexures: [],
        hasTablesOrSchedules: false,
        isLikelyIncomplete: false,
        warnings: [
          {
            code: 'SHORT_CONTENT',
            severity: 'info',
            message: 'Legacy v1 report — original text metadata was not recorded.',
          },
        ],
      };

  const context: ContractContextInput = {
    contractType: 'GENERAL',
    parties: [],
    userPartyName: 'Not captured in legacy v1 scan',
    userRole: 'General Reviewer (Legacy v1)',
    governingLaw: 'Not specified',
    jurisdiction: 'Not specified',
    purpose: 'Legacy v1 risk scan',
    documentForm: 'DRAFT',
  };

  const risks: RiskFinding[] = legacyClauses.map((c, idx) => {
    const sev =
      c.severity === 'high' || c.severity === 'medium' || c.severity === 'low'
        ? c.severity
        : 'medium';
    return {
      id: `legacy-risk-${idx + 1}`,
      title: `${c.category || 'Contract Clause'} Risk`,
      category: c.category || 'general',
      categoryLabel: c.category || 'General',
      severity: sev,
      clauseNature: 'commercially_unfavourable',
      exactClause: c.clause || '',
      clauseReference: 'Not captured in legacy v1 scan',
      pageReference: 'Not specified',
      affectedParty: 'User',
      plainExplanation: c.risk || '',
      whyRisky: c.risk || '',
      realWorldConsequences: 'Not captured separately in legacy v1 scan.',
      financialOperationalImpact: 'Not captured separately in legacy v1 scan.',
      recommendedAction: c.alternative ? 'Negotiate suggested alternative wording.' : 'Review with counterparty.',
      suggestedAmendment: c.alternative || '',
      negotiationPriority: sev === 'high' ? 'essential' : sev === 'medium' ? 'strongly_recommended' : 'optional',
      confidence: 'medium',
    };
  });

  const assessment = computeExplainableAssessment({
    risks,
    missingProtections: [],
    completeness,
    contractType: 'GENERAL',
    governingLawSpecified: false,
    userRoleSpecified: false,
  });

  const payload: FullAnalysisPayload = {
    schemaVersion: 2,
    reportType: 'CONTRACT',
    context,
    completeness,
    executiveSummary: {
      contractTypeAndPurpose: { value: report.contractName, status: 'inferred' },
      partiesInvolved: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      effectiveAndExpiryDates: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      contractValue: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      paymentTerms: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      scopeOfWork: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      partyResponsibilities: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      terminationConditions: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      noticePeriods: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      renewalConditions: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      financialLiabilities: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      governingLawAndJurisdiction: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      majorRestrictions: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      importantDeadlines: { value: 'Not captured in legacy v1 scan', status: 'not_specified' },
      mostSignificantConcerns: risks.slice(0, 3).map(r => r.plainExplanation),
    },
    assessment,
    risks,
    missingProtections: [],
    actionPlan: {
      criticalIssuesToResolve: risks.filter(r => r.severity === 'high').map(r => r.plainExplanation),
      termsToNegotiate: risks.filter(r => r.severity === 'medium').map(r => r.plainExplanation),
      informationToClarify: ['Upgrade this legacy v1 report to a full Workspace to unlock Missing Protections, Executive Summary, and Obligations.'],
      obligationsToVerify: [],
      termsToAcknowledge: risks.filter(r => r.severity === 'low').map(r => r.plainExplanation),
      issuesRequiringLegalReview: [],
      overallRecommendation: assessment.overallRecommendation,
      decisionRationale: 'Normalized from a legacy v1 ContractGuard risk scan.',
    },
    obligations: [],
    legalDisclaimer:
      'ContractGuard provides informational decision support and does not constitute legal advice.',
    generatedAt: createdAtISO,
  };

  return {
    id: report.id,
    contractName: report.contractName,
    contractText: report.contractText,
    textRetained: report.textRetained ?? true,
    riskScore: report.riskScore,
    schemaVersion: 1,
    isLegacy: true,
    createdAt: createdAtISO,
    workspaceId: report.workspaceId ?? null,
    versionId: report.versionId ?? null,
    payload,
    receipt: report.receipt
      ? {
          txId: report.receipt.txId,
          amount: report.receipt.amount,
          asset: report.receipt.asset,
          network: report.receipt.network || 'algorand-testnet',
          fromAddr: report.receipt.fromAddr,
          toAddr: report.receipt.toAddr,
          createdAt:
            typeof report.receipt.createdAt === 'string'
              ? report.receipt.createdAt
              : report.receipt.createdAt.toISOString(),
        }
      : null,
  };
}

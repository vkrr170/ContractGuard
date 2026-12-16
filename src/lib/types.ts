export type ContractType =
  | 'EMPLOYMENT'
  | 'RENTAL_LEASE'
  | 'FREELANCE'
  | 'SERVICE_MSA'
  | 'NDA'
  | 'TENDER'
  | 'VENDOR'
  | 'PARTNERSHIP'
  | 'PURCHASE_SALE'
  | 'GENERAL';

export type DocumentForm = 'DRAFT' | 'SIGNED_AGREEMENT' | 'TENDER_DOCUMENT';

export type RetentionMode = 'PERMANENT' | 'EPHEMERAL';

export type ContractLifecycleStage =
  | 'DRAFT'
  | 'UNDER_REVIEW'
  | 'NEGOTIATION'
  | 'READY_FOR_APPROVAL'
  | 'SIGNED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'TERMINATED'
  | 'ARCHIVED';

export type TenderLifecycleStage =
  | 'TENDER_REVIEW'
  | 'ELIGIBILITY_CHECK'
  | 'CLARIFICATION_PHASE'
  | 'BID_PREPARATION'
  | 'SUBMITTED'
  | 'AWARDED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'LOST_WITHDRAWN'
  | 'ARCHIVED';

export type AnyLifecycleStage = ContractLifecycleStage | TenderLifecycleStage;

export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low' | 'informational';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type ClauseNature =
  | 'commercially_unfavourable'
  | 'ambiguous'
  | 'potentially_legally_questionable'
  | 'mandatory_obligation';

export type NegotiationPriority =
  | 'essential'
  | 'strongly_recommended'
  | 'optional'
  | 'non_negotiable';

export type ProvenanceStatus = 'explicit' | 'inferred' | 'not_specified';

export type OverallRecommendation =
  | 'NO_MAJOR_ISSUES'
  | 'CLARIFICATION_RECOMMENDED'
  | 'NEGOTIATION_RECOMMENDED'
  | 'SIGNIFICANT_RISKS'
  | 'LEGAL_REVIEW_STRONGLY_RECOMMENDED'
  | 'INSUFFICIENT_INFORMATION';

export type RiskCategoryKey =
  | 'payment_terms'
  | 'indemnification'
  | 'liability_limitations'
  | 'termination'
  | 'automatic_renewal'
  | 'ip_ownership'
  | 'confidentiality'
  | 'non_compete'
  | 'exclusivity'
  | 'dispute_resolution'
  | 'governing_law_jurisdiction'
  | 'data_protection'
  | 'force_majeure'
  | 'penalties_deductions'
  | 'refund_conditions'
  | 'warranties'
  | 'performance_guarantees'
  | 'unilateral_modification'
  | 'scope_of_work'
  | 'acceptance_criteria'
  | 'assignment_subcontracting'
  | 'compliance_requirements';

export interface ContractTypeMeta {
  id: ContractType;
  label: string;
  shortLabel: string;
  commonRoles: string[];
  relevantRiskCategories: RiskCategoryKey[];
  isTender: boolean;
}

export const ALL_RISK_CATEGORIES: Record<RiskCategoryKey, string> = {
  payment_terms: 'Payment Terms',
  indemnification: 'Indemnification',
  liability_limitations: 'Liability Limitations',
  termination: 'Termination',
  automatic_renewal: 'Automatic Renewal',
  ip_ownership: 'Intellectual Property Ownership',
  confidentiality: 'Confidentiality',
  non_compete: 'Non-Compete Restrictions',
  exclusivity: 'Exclusivity',
  dispute_resolution: 'Dispute Resolution',
  governing_law_jurisdiction: 'Governing Law & Jurisdiction',
  data_protection: 'Data Protection',
  force_majeure: 'Force Majeure',
  penalties_deductions: 'Penalties & Deductions',
  refund_conditions: 'Refund Conditions',
  warranties: 'Warranties',
  performance_guarantees: 'Performance Guarantees',
  unilateral_modification: 'Unilateral Modification Rights',
  scope_of_work: 'Scope of Work',
  acceptance_criteria: 'Acceptance Criteria',
  assignment_subcontracting: 'Assignment & Subcontracting',
  compliance_requirements: 'Compliance Requirements',
};

export const CONTRACT_TYPES: Record<ContractType, ContractTypeMeta> = {
  EMPLOYMENT: {
    id: 'EMPLOYMENT',
    label: 'Employment Agreement',
    shortLabel: 'Employment',
    commonRoles: ['Employee / Candidate', 'Employer / Company'],
    relevantRiskCategories: [
      'payment_terms',
      'termination',
      'ip_ownership',
      'confidentiality',
      'non_compete',
      'exclusivity',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'penalties_deductions',
      'unilateral_modification',
      'scope_of_work',
      'compliance_requirements',
    ],
    isTender: false,
  },
  RENTAL_LEASE: {
    id: 'RENTAL_LEASE',
    label: 'Rental / Lease Agreement',
    shortLabel: 'Rental & Lease',
    commonRoles: ['Tenant / Lessee', 'Landlord / Lessor'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'automatic_renewal',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'force_majeure',
      'penalties_deductions',
      'refund_conditions',
      'unilateral_modification',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: false,
  },
  FREELANCE: {
    id: 'FREELANCE',
    label: 'Freelance / Independent Contractor Agreement',
    shortLabel: 'Freelance',
    commonRoles: ['Freelancer / Contractor', 'Client / Hiring Company'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'ip_ownership',
      'confidentiality',
      'non_compete',
      'exclusivity',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'penalties_deductions',
      'refund_conditions',
      'warranties',
      'unilateral_modification',
      'scope_of_work',
      'acceptance_criteria',
      'assignment_subcontracting',
    ],
    isTender: false,
  },
  SERVICE_MSA: {
    id: 'SERVICE_MSA',
    label: 'Service / Master Service Agreement',
    shortLabel: 'Service Agreement',
    commonRoles: ['Service Provider / Agency', 'Client / Customer'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'automatic_renewal',
      'ip_ownership',
      'confidentiality',
      'exclusivity',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'force_majeure',
      'penalties_deductions',
      'refund_conditions',
      'warranties',
      'performance_guarantees',
      'unilateral_modification',
      'scope_of_work',
      'acceptance_criteria',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: false,
  },
  NDA: {
    id: 'NDA',
    label: 'Non-Disclosure Agreement (NDA)',
    shortLabel: 'NDA',
    commonRoles: ['Receiving Party', 'Disclosing Party', 'Mutual Party'],
    relevantRiskCategories: [
      'indemnification',
      'liability_limitations',
      'termination',
      'ip_ownership',
      'confidentiality',
      'non_compete',
      'exclusivity',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'unilateral_modification',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: false,
  },
  TENDER: {
    id: 'TENDER',
    label: 'Government / Commercial Tender (RFP / RFQ / NIT)',
    shortLabel: 'Tender',
    commonRoles: ['Bidder / Applicant', 'Consortium Lead', 'Subcontractor', 'Issuing Authority'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'ip_ownership',
      'confidentiality',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'force_majeure',
      'penalties_deductions',
      'refund_conditions',
      'warranties',
      'performance_guarantees',
      'unilateral_modification',
      'scope_of_work',
      'acceptance_criteria',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: true,
  },
  VENDOR: {
    id: 'VENDOR',
    label: 'Vendor / Procurement Agreement',
    shortLabel: 'Vendor',
    commonRoles: ['Vendor / Supplier', 'Buyer / Enterprise'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'automatic_renewal',
      'ip_ownership',
      'confidentiality',
      'exclusivity',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'force_majeure',
      'penalties_deductions',
      'refund_conditions',
      'warranties',
      'performance_guarantees',
      'unilateral_modification',
      'scope_of_work',
      'acceptance_criteria',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: false,
  },
  PARTNERSHIP: {
    id: 'PARTNERSHIP',
    label: 'Partnership / Joint Venture Agreement',
    shortLabel: 'Partnership',
    commonRoles: ['Managing Partner', 'Minority / Silent Partner', 'Joint Venture Party'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'ip_ownership',
      'confidentiality',
      'non_compete',
      'exclusivity',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'data_protection',
      'force_majeure',
      'penalties_deductions',
      'unilateral_modification',
      'scope_of_work',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: false,
  },
  PURCHASE_SALE: {
    id: 'PURCHASE_SALE',
    label: 'Purchase & Sale Agreement',
    shortLabel: 'Purchase & Sale',
    commonRoles: ['Buyer / Purchaser', 'Seller / Vendor'],
    relevantRiskCategories: [
      'payment_terms',
      'indemnification',
      'liability_limitations',
      'termination',
      'ip_ownership',
      'confidentiality',
      'dispute_resolution',
      'governing_law_jurisdiction',
      'force_majeure',
      'penalties_deductions',
      'refund_conditions',
      'warranties',
      'performance_guarantees',
      'acceptance_criteria',
      'assignment_subcontracting',
      'compliance_requirements',
    ],
    isTender: false,
  },
  GENERAL: {
    id: 'GENERAL',
    label: 'General Agreement',
    shortLabel: 'General',
    commonRoles: ['First Party', 'Second Party', 'Signatory'],
    relevantRiskCategories: Object.keys(ALL_RISK_CATEGORIES) as RiskCategoryKey[],
    isTender: false,
  },
};

export const CONTRACT_LIFECYCLE_STAGES: Array<{ id: ContractLifecycleStage; label: string }> = [
  { id: 'DRAFT', label: 'Draft' },
  { id: 'UNDER_REVIEW', label: 'Under Review' },
  { id: 'NEGOTIATION', label: 'Negotiation' },
  { id: 'READY_FOR_APPROVAL', label: 'Ready for Approval' },
  { id: 'SIGNED', label: 'Signed' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'EXPIRED', label: 'Expired' },
  { id: 'TERMINATED', label: 'Terminated' },
  { id: 'ARCHIVED', label: 'Archived' },
];

export const TENDER_LIFECYCLE_STAGES: Array<{ id: TenderLifecycleStage; label: string }> = [
  { id: 'TENDER_REVIEW', label: 'Tender Review' },
  { id: 'ELIGIBILITY_CHECK', label: 'Eligibility Check' },
  { id: 'CLARIFICATION_PHASE', label: 'Clarification Phase' },
  { id: 'BID_PREPARATION', label: 'Bid Preparation' },
  { id: 'SUBMITTED', label: 'Bid Submitted' },
  { id: 'AWARDED', label: 'Awarded' },
  { id: 'ACTIVE', label: 'Contract Active' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'LOST_WITHDRAWN', label: 'Not Awarded / Withdrawn' },
  { id: 'ARCHIVED', label: 'Archived' },
];

export const RECOMMENDATION_LABELS: Record<OverallRecommendation, { label: string; tone: SeverityLevel }> = {
  NO_MAJOR_ISSUES: {
    label: 'No major issues identified within the reviewed content',
    tone: 'low',
  },
  CLARIFICATION_RECOMMENDED: {
    label: 'Clarification recommended',
    tone: 'informational',
  },
  NEGOTIATION_RECOMMENDED: {
    label: 'Negotiation recommended before signing',
    tone: 'medium',
  },
  SIGNIFICANT_RISKS: {
    label: 'Significant risks require resolution',
    tone: 'high',
  },
  LEGAL_REVIEW_STRONGLY_RECOMMENDED: {
    label: 'Professional legal review strongly recommended',
    tone: 'critical',
  },
  INSUFFICIENT_INFORMATION: {
    label: 'Insufficient information to assess reliably',
    tone: 'medium',
  },
};

export interface PartyInfo {
  name: string;
  roleLabel: string;
}

export interface DocumentCompletenessWarning {
  code:
    | 'SCANNED_OR_EMPTY'
    | 'UNREADABLE_PAGES'
    | 'PAGE_NUMBER_GAP'
    | 'MISSING_ANNEXURE_OR_SCHEDULE'
    | 'INCOMPLETE_AGREEMENT'
    | 'TABLES_DETECTED'
    | 'SHORT_CONTENT';
  severity: 'blocking' | 'warning' | 'info';
  message: string;
  details?: string[];
}

export interface DocumentCompletenessReport {
  status: 'COMPLETE' | 'PARTIAL_WARNINGS' | 'UNREADABLE';
  canAnalyze: boolean;
  wordCount: number;
  charCount: number;
  estimatedPages: number;
  unreadablePages: number[];
  missingPageNumbers: number[];
  referencedExternalDocs: string[];
  missingAnnexures: string[];
  hasTablesOrSchedules: boolean;
  isLikelyIncomplete: boolean;
  warnings: DocumentCompletenessWarning[];
}

export interface ContractContextPrecheck {
  detectedContractType: ContractType;
  typeConfidence: ConfidenceLevel;
  parties: PartyInfo[];
  candidateUserRoles: string[];
  isRoleAmbiguous: boolean;
  governingLaw: { value: string; explicitlyStated: boolean };
  jurisdiction: { value: string; explicitlyStated: boolean };
  documentForm: DocumentForm;
  purpose: string;
  keyTopicsPreview: string[];
  estimatedSections: number;
  previewNote: string;
}

export interface ContractContextInput {
  contractType: ContractType;
  parties: PartyInfo[];
  userPartyName: string;
  userRole: string;
  governingLaw: string;
  jurisdiction: string;
  purpose: string;
  documentForm: DocumentForm;
  userConcerns?: string;
}

export interface ProvenanceField {
  value: string;
  status: ProvenanceStatus;
}

export interface ExecutiveSummary {
  contractTypeAndPurpose: ProvenanceField;
  partiesInvolved: ProvenanceField;
  effectiveAndExpiryDates: ProvenanceField;
  contractValue: ProvenanceField;
  paymentTerms: ProvenanceField;
  scopeOfWork: ProvenanceField;
  partyResponsibilities: ProvenanceField;
  terminationConditions: ProvenanceField;
  noticePeriods: ProvenanceField;
  renewalConditions: ProvenanceField;
  financialLiabilities: ProvenanceField;
  governingLawAndJurisdiction: ProvenanceField;
  majorRestrictions: ProvenanceField;
  importantDeadlines: ProvenanceField;
  mostSignificantConcerns: string[];
}

export interface QuoteVerification {
  verified: boolean;
  matchType: 'exact' | 'normalized' | 'unverified';
  pageHint?: number;
  note?: string;
}

export interface RiskFinding {
  id: string;
  title: string;
  category: RiskCategoryKey | string;
  categoryLabel: string;
  severity: SeverityLevel;
  clauseNature: ClauseNature;
  exactClause: string;
  clauseReference: string;
  pageReference: string;
  affectedParty: string;
  plainExplanation: string;
  whyRisky: string;
  realWorldConsequences: string;
  financialOperationalImpact: string;
  recommendedAction: string;
  suggestedAmendment: string;
  negotiationPriority: NegotiationPriority;
  confidence: ConfidenceLevel;
  quoteVerification?: QuoteVerification;
}

export interface MissingProtection {
  id: string;
  title: string;
  whatIsMissing: string;
  whyItMatters: string;
  potentialConsequences: string;
  importance: 'essential' | 'optional';
  recommendedProvision: string;
  legalReviewAdvisable: boolean;
}

export interface CategoryAssessment {
  key: 'financial' | 'liability' | 'operational' | 'termination' | 'compliance' | 'intellectual_property';
  label: string;
  status: 'critical' | 'high' | 'medium' | 'low' | 'not_applicable';
  findingCount: number;
  summary: string;
}

export interface ExplainableAssessment {
  overallRiskTier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFORMATIONAL' | 'INSUFFICIENT_INFO';
  overallRecommendation: OverallRecommendation;
  explainableScore: number | null;
  scoreDisclaimer: string;
  scoreBreakdown: string[];
  criticalOverrideApplied: boolean;
  analysisConfidence: ConfidenceLevel;
  confidenceReason: string;
  completenessStatus: DocumentCompletenessReport['status'];
  insufficientInformation: boolean;
  insufficientReason?: string;
  severityCounts: Record<SeverityLevel, number>;
  categoryAssessments: CategoryAssessment[];
}

export interface ActionPlan {
  criticalIssuesToResolve: string[];
  termsToNegotiate: string[];
  informationToClarify: string[];
  obligationsToVerify: string[];
  termsToAcknowledge: string[];
  issuesRequiringLegalReview: string[];
  overallRecommendation: OverallRecommendation;
  decisionRationale: string;
}

export interface ExtractedObligationInput {
  title: string;
  description: string;
  category:
    | 'PAYMENT'
    | 'INVOICE'
    | 'EXPIRY'
    | 'RENEWAL'
    | 'TERMINATION_NOTICE'
    | 'DELIVERABLE'
    | 'SECURITY_DEPOSIT'
    | 'WARRANTY'
    | 'COMPLIANCE'
    | 'TENDER_SUBMISSION'
    | 'PERFORMANCE_GUARANTEE'
    | 'OTHER';
  responsibleParty: string;
  isUserObligation: boolean;
  clauseReference: string;
  dueType: 'SPECIFIC_DATE' | 'RELATIVE_EVENT' | 'RECURRING' | 'ONGOING';
  dueDateISO?: string | null;
  dueDateText: string;
  triggerEvent?: string;
  recurrenceRule?: string;
  consequences: string;
}

export interface BusinessProfile {
  entityName: string;
  entityType: string;
  yearsInOperation?: number;
  annualTurnover?: string;
  netWorth?: string;
  registrations: string[];
  certifications: string[];
  pastProjectSummary: string;
  maxSingleProjectValue?: string;
  keyPersonnelSummary?: string;
  blacklistedOrDebarred: boolean;
  notes?: string;
}

export type TenderMatchStatus =
  | 'MEETS'
  | 'DOES_NOT_MEET'
  | 'ADDITIONAL_INFO_REQUIRED'
  | 'VERIFICATION_REQUIRED'
  | 'NOT_APPLICABLE';

export interface TenderExtractedRequirement {
  id: string;
  category:
    | 'ELIGIBILITY'
    | 'FINANCIAL_QUALIFICATION'
    | 'TECHNICAL_QUALIFICATION'
    | 'EMD_SECURITY'
    | 'REGISTRATION_CERTIFICATE'
    | 'SUBMISSION_DOCUMENT'
    | 'BID_CONDITION';
  requirementKind:
    | 'mandatory_qualification'
    | 'commercial_risk'
    | 'post_award_obligation'
    | 'clarifiable_condition';
  title: string;
  description: string;
  thresholdOrMetric: string;
  clauseReference: string;
  isMandatory: boolean;
  disqualificationRisk: string;
  matchStatus: TenderMatchStatus;
  matchRationale: string;
}

export interface TenderAnalysisPayload {
  tenderOverview: {
    issuingAuthority: ProvenanceField;
    tenderTitleAndRef: ProvenanceField;
    estimatedValue: ProvenanceField;
    minimumTurnover: ProvenanceField;
    requiredExperience: ProvenanceField;
    bidSecurityEmd: ProvenanceField;
    performanceGuarantee: ProvenanceField;
    mandatoryRegistrations: ProvenanceField;
    requiredCertificates: ProvenanceField;
    technicalBidConditions: ProvenanceField;
    financialBidConditions: ProvenanceField;
    preBidMeetingDetails: ProvenanceField;
    clarificationDeadline: ProvenanceField;
    submissionDeadline: ProvenanceField;
  };
  overallEligibility:
    | 'POTENTIALLY_ELIGIBLE'
    | 'POTENTIALLY_INELIGIBLE'
    | 'ADDITIONAL_INFORMATION_REQUIRED';
  eligibilitySummary: string;
  requirements: TenderExtractedRequirement[];
  disqualificationConditions: Array<{
    condition: string;
    clauseReference: string;
    severity: SeverityLevel;
  }>;
  commercialRisks: RiskFinding[];
  postAwardObligations: Array<{
    title: string;
    description: string;
    clauseReference: string;
    penaltyOrImpact: string;
  }>;
  clarifiableConditions: Array<{
    topic: string;
    ambiguityOrQuestion: string;
    clauseReference: string;
    suggestedClarificationQuestion: string;
  }>;
  submissionChecklist: Array<{
    category: TenderExtractedRequirement['category'];
    title: string;
    description: string;
    clauseReference: string;
    isMandatory: boolean;
  }>;
}

export interface FullAnalysisPayload {
  schemaVersion: 2;
  reportType: 'CONTRACT' | 'TENDER';
  context: ContractContextInput;
  completeness: DocumentCompletenessReport;
  executiveSummary: ExecutiveSummary;
  assessment: ExplainableAssessment;
  risks: RiskFinding[];
  missingProtections: MissingProtection[];
  actionPlan: ActionPlan;
  obligations: ExtractedObligationInput[];
  tenderAnalysis?: TenderAnalysisPayload;
  aiInsufficientInfo?: boolean;
  aiInsufficientReason?: string;
  legalDisclaimer: string;
  generatedAt: string;
}

export interface NegotiationPackageItem {
  sourceId: string;
  title: string;
  classification: 'essential' | 'strongly_recommended' | 'optional';
  originalClauseOrGap: string;
  suggestedReplacementClause: string;
  supportingReason: string;
  fallbackPosition: string;
  questionsForCounterparty: string[];
}

export interface NegotiationPackagePayload {
  title: string;
  mode: 'CONTRACT_NEGOTIATION' | 'TENDER_CLARIFICATION';
  consolidatedSummary: string;
  items: NegotiationPackageItem[];
  negotiationEmailDraft: string;
  amendmentRequestMemo: string;
  disclaimer: string;
}

export interface VersionComparisonPayload {
  baseVersionLabel: string;
  revisedVersionLabel: string;
  overallChangeSummary: string;
  amendmentsIncorporatedSummary: string;
  addedClauses: Array<{ title: string; summary: string; revisedClause: string; riskImpact: string }>;
  removedClauses: Array<{ title: string; summary: string; previousClause: string; riskImpact: string }>;
  modifiedClauses: Array<{
    title: string;
    baseClause: string;
    revisedClause: string;
    practicalMeaningChange: string;
    riskDirection: 'improved' | 'worsened' | 'neutral';
  }>;
  riskEvolution: Array<{
    riskTitle: string;
    status: 'resolved' | 'reduced' | 'increased' | 'newly_introduced' | 'unresolved';
    explanation: string;
    previousSeverity?: SeverityLevel;
    newSeverity?: SeverityLevel;
  }>;
  keyShifts: {
    paymentTermsChanges: string;
    liabilityChanges: string;
    obligationsAndDeadlinesChanges: string;
  };
  amendmentVerification: Array<{
    requestedItem: string;
    status: 'incorporated' | 'partially_incorporated' | 'not_incorporated' | 'unclear';
    notes: string;
  }>;
}

export interface AssistantAnswerPayload {
  answer: string;
  citations: Array<{
    clauseReference: string;
    quote: string;
    verified: boolean;
    pageHint?: number;
  }>;
  documentFacts: string[];
  generalLegalContext: string[];
  unavailableInformation: string[];
  disclaimer: string;
}

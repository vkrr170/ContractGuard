import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { inspectDocumentCompleteness } from '../src/lib/document-inspector';
import { previewAndRedactText } from '../src/lib/redaction';
import {
  enforceEvidenceIntegrity,
  verifyQuoteAgainstSource,
} from '../src/lib/quote-verifier';
import { computeExplainableAssessment } from '../src/lib/risk-scoring';
import { computeClauseSideBySideDiff } from '../src/lib/diff';
import { normalizeReportRecord } from '../src/lib/legacy-adapter';
import {
  buildComprehensiveReportMarkdown,
  buildExecutiveSummaryMarkdown,
  buildNegotiationPackageMarkdown,
  buildObligationsICS,
  buildTenderChecklistMarkdown,
} from '../src/lib/exporters';
import {
  CONTRACT_TYPES,
  type MissingProtection,
  type RiskFinding,
} from '../src/lib/types';

function canonicalHash(parts: Record<string, unknown>): string {
  const canonical = JSON.stringify(parts, Object.keys(parts).sort());
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

describe('1. Document Completeness Inspector', () => {
  it('blocks unreadable / scanned-image PDFs before payment', () => {
    const res = inspectDocumentCompleteness('   ', {
      numPages: 4,
      perPageChars: [0, 5, 2, 0],
    });
    assert.equal(res.status, 'UNREADABLE');
    assert.equal(res.canAnalyze, false);
    assert.ok(res.warnings.some(w => w.code === 'SCANNED_OR_EMPTY'));
  });

  it('detects missing annexures, schedules, and page gaps', () => {
    const text = `
      [Page 1]
      MASTER SERVICE AGREEMENT. Page 1 of 4.
      The deliverables and milestone pricing are set forth in Annexure A and Schedule B.
      [Page 2]
      Page 2 of 4.
      Payment shall be made within 30 days of invoice receipt.
      IN WITNESS WHEREOF, signed on this 1st day of March 2026.
    `;
    const res = inspectDocumentCompleteness(text, {
      numPages: 2,
      perPageChars: [220, 120],
    });
    assert.equal(res.canAnalyze, true);
    assert.equal(res.status, 'PARTIAL_WARNINGS');
    assert.ok(res.missingAnnexures.some(a => /Annexure A/i.test(a)));
    assert.ok(res.missingPageNumbers.includes(3));
    assert.ok(res.missingPageNumbers.includes(4));
  });
});

describe('2. Sensitive Information Redaction', () => {
  it('redacts emails, phones, tax IDs, bank accounts, and custom party names', () => {
    const sample =
      'Employee Johnathan Doe (john.doe@acme.io, +1-415-555-0192, SSN 123-45-6789, Account No: 9988776655) joins Acme Corp.';
    const result = previewAndRedactText(sample, {
      redactEmails: true,
      redactPhones: true,
      redactTaxAndGovIds: true,
      redactBankDetails: true,
      customTerms: [{ term: 'Johnathan Doe', replacement: '[EMPLOYEE]' }],
    });

    assert.ok(!result.redactedText.includes('john.doe@acme.io'));
    assert.ok(!result.redactedText.includes('123-45-6789'));
    assert.ok(!result.redactedText.includes('9988776655'));
    assert.ok(result.redactedText.includes('[EMPLOYEE]'));
    assert.ok(result.totalReplacements >= 5);
  });
});

describe('3. Verbatim Quote Verification & Anti-Fabrication', () => {
  const source = `
    [Page 1]
    1. Termination. The Employer may terminate this Employment Agreement at any time without cause or prior notice.
    [Page 2]
    2. Non-Compete. Employee shall not work for any competing technology business worldwide for five (5) years after separation.
  `;

  it('verifies exact and whitespace-normalized quotes with page hint', () => {
    const exact = verifyQuoteAgainstSource(
      'The Employer may terminate this Employment Agreement at any time without cause or prior notice.',
      source
    );
    assert.equal(exact.verified, true);
    assert.equal(exact.matchType, 'exact');
    assert.equal(exact.pageHint, 1);

    const normalized = verifyQuoteAgainstSource(
      'Employee shall not work   for any competing technology business worldwide for five (5) years after separation.',
      source
    );
    assert.equal(normalized.verified, true);
    assert.equal(normalized.matchType, 'normalized');
    assert.equal(normalized.pageHint, 2);
  });

  it('flags fabricated quotes as unverified and lowers confidence to low', () => {
    const findings: RiskFinding[] = [
      {
        id: 'r1',
        title: 'Fabricated Clause',
        category: 'indemnification',
        categoryLabel: 'Indemnification',
        severity: 'high',
        clauseNature: 'commercially_unfavourable',
        exactClause: 'Contractor waives all statutory rights across the entire universe forever.',
        clauseReference: 'Clause 99',
        pageReference: 'Not specified',
        affectedParty: 'Employee',
        plainExplanation: 'Test',
        whyRisky: 'Test',
        realWorldConsequences: 'Test',
        financialOperationalImpact: 'Test',
        recommendedAction: 'Test',
        suggestedAmendment: 'Test',
        negotiationPriority: 'essential',
        confidence: 'high',
      },
    ];

    const verified = enforceEvidenceIntegrity(findings, source);
    assert.equal(verified[0].quoteVerification?.verified, false);
    assert.equal(verified[0].confidence, 'low');
  });
});

describe('4. Explainable Risk Assessment & Anti-Averaging Floor', () => {
  const cleanCompleteness = inspectDocumentCompleteness(
    'This Freelance Agreement between Client and Freelancer defines deliverables, payment terms, IP assignment, and termination. '.repeat(
      12
    ) + 'Signed by both parties.'
  );

  it('prevents averaging 1 Critical risk with 12 Low risks from hiding severity', () => {
    const makeRisk = (idx: number, severity: RiskFinding['severity']): RiskFinding => ({
      id: `r-${idx}`,
      title: `Risk ${idx}`,
      category: severity === 'critical' ? 'indemnification' : 'payment_terms',
      categoryLabel: 'Test',
      severity,
      clauseNature: 'commercially_unfavourable',
      exactClause: 'This Freelance Agreement between Client and Freelancer defines deliverables',
      clauseReference: `Clause ${idx}`,
      pageReference: 'Page 1',
      affectedParty: 'Freelancer',
      plainExplanation: 'Explanation',
      whyRisky: 'Why',
      realWorldConsequences: 'Consequences',
      financialOperationalImpact: 'Impact',
      recommendedAction: 'Action',
      suggestedAmendment: 'Amendment',
      negotiationPriority: 'essential',
      confidence: 'high',
      quoteVerification: { verified: true, matchType: 'exact', pageHint: 1 },
    });

    const risks: RiskFinding[] = [
      makeRisk(0, 'critical'),
      ...Array.from({ length: 12 }, (_, i) => makeRisk(i + 1, 'low')),
    ];

    const missing: MissingProtection[] = [
      {
        id: 'mp-1',
        title: 'Missing Liability Cap',
        whatIsMissing: 'No monetary cap on contractor liability.',
        whyItMatters: 'Uncapped exposure puts personal assets at risk.',
        potentialConsequences: 'Unlimited damages liability.',
        importance: 'essential',
        recommendedProvision: 'Cap aggregate liability to total fees paid in the prior 12 months.',
        legalReviewAdvisable: true,
      },
    ];

    const assessment = computeExplainableAssessment({
      risks,
      missingProtections: missing,
      completeness: cleanCompleteness,
      contractType: 'FREELANCE',
    });

    assert.equal(assessment.overallRiskTier, 'CRITICAL');
    assert.ok((assessment.explainableScore ?? 0) >= 78);
    assert.equal(assessment.overallRecommendation, 'LEGAL_REVIEW_STRONGLY_RECOMMENDED');
  });

  it('returns INSUFFICIENT_INFORMATION instead of a low score when document is unreadable', () => {
    const unreadable = inspectDocumentCompleteness('short');
    const assessment = computeExplainableAssessment({
      risks: [],
      missingProtections: [],
      completeness: unreadable,
      contractType: 'NDA',
    });

    assert.equal(assessment.insufficientInformation, true);
    assert.equal(assessment.explainableScore, null);
    assert.equal(assessment.overallRecommendation, 'INSUFFICIENT_INFORMATION');
  });

  it('marks IP risk as not applicable for Rental/Lease contracts with no IP clauses', () => {
    const assessment = computeExplainableAssessment({
      risks: [],
      missingProtections: [],
      completeness: cleanCompleteness,
      contractType: 'RENTAL_LEASE',
    });
    const ipCat = assessment.categoryAssessments.find(
      c => c.key === 'intellectual_property'
    );
    assert.equal(ipCat?.status, 'not_applicable');
  });
});

describe('5. Contract Type Matrix, Role Perspective & Multi-Contract Fixtures', () => {
  it('supports all 10 required contract types and distinct role perspectives', () => {
    const requiredTypes = [
      'EMPLOYMENT',
      'RENTAL_LEASE',
      'FREELANCE',
      'SERVICE_MSA',
      'NDA',
      'TENDER',
      'VENDOR',
      'PARTNERSHIP',
      'PURCHASE_SALE',
      'GENERAL',
    ] as const;

    for (const t of requiredTypes) {
      assert.ok(CONTRACT_TYPES[t], `Missing contract type ${t}`);
      assert.ok(CONTRACT_TYPES[t].commonRoles.length >= 2);
    }
    assert.equal(CONTRACT_TYPES.TENDER.isTender, true);
    assert.equal(CONTRACT_TYPES.NDA.isTender, false);
  });

  it('differentiates Employee vs Employer perspective and request hashes on the same Employment Agreement', () => {
    const employmentText = `
      [Page 1]
      EMPLOYMENT AGREEMENT between Horizon Tech Inc. ("Employer") and Priya Sharma ("Employee").
      1. Compensation: Employer will pay $120,000 annually on a bi-weekly basis.
      2. Termination: Employer may terminate Employee at any time immediately without notice or severance, while Employee must give 90 days written notice.
      3. Post-Employment Non-Compete: Employee agrees not to work in software engineering globally for 36 months following termination.
      4. IP Assignment: All inventions made on or off company hours, even unrelated to Employer's business, belong exclusively to Employer.
      IN WITNESS WHEREOF, signed by both parties.
    `;
    const completeness = inspectDocumentCompleteness(employmentText);
    assert.equal(completeness.canAnalyze, true);

    const employeeHash = canonicalHash({
      text: employmentText,
      contractType: 'EMPLOYMENT',
      userRole: 'Employee / Candidate',
    });
    const employerHash = canonicalHash({
      text: employmentText,
      contractType: 'EMPLOYMENT',
      userRole: 'Employer / Company',
    });
    assert.notEqual(employeeHash, employerHash);

    const employeeRisks = enforceEvidenceIntegrity(
      [
        {
          id: 'emp-1',
          title: 'Asymmetric Termination & 90-Day Lock-In',
          category: 'termination',
          categoryLabel: 'Termination',
          severity: 'high',
          clauseNature: 'commercially_unfavourable',
          exactClause:
            'Employer may terminate Employee at any time immediately without notice or severance, while Employee must give 90 days written notice.',
          clauseReference: 'Clause 2',
          pageReference: 'Not specified',
          affectedParty: 'Employee / Candidate',
          plainExplanation: 'Employer can fire without notice while Employee is locked in for 90 days.',
          whyRisky: 'Severe imbalance leaving Employee without severance or transition buffer.',
          realWorldConsequences: 'Sudden income loss without notice pay.',
          financialOperationalImpact: 'Up to 3 months salary asymmetry.',
          recommendedAction: 'Request mutual 30-day notice or severance in lieu.',
          suggestedAmendment: 'Either party may terminate with 30 days written notice.',
          negotiationPriority: 'essential',
          confidence: 'high',
        },
        {
          id: 'emp-2',
          title: 'Overbroad Off-Hours IP Assignment',
          category: 'ip_ownership',
          categoryLabel: 'Intellectual Property Ownership',
          severity: 'critical',
          clauseNature: 'potentially_legally_questionable',
          exactClause:
            "All inventions made on or off company hours, even unrelated to Employer's business, belong exclusively to Employer.",
          clauseReference: 'Clause 4',
          pageReference: 'Not specified',
          affectedParty: 'Employee / Candidate',
          plainExplanation: 'Captures personal side projects unrelated to work.',
          whyRisky: 'Claims ownership over personal IP created on private equipment.',
          realWorldConsequences: 'Loss of rights to personal open-source or weekend projects.',
          financialOperationalImpact: 'Forfeiture of independent IP value.',
          recommendedAction: 'Carve out personal projects developed on own time without company resources.',
          suggestedAmendment: 'Exclude inventions developed entirely on Employee own time unrelated to Employer business.',
          negotiationPriority: 'essential',
          confidence: 'high',
        },
      ],
      employmentText
    );

    assert.equal(employeeRisks[0].quoteVerification?.verified, true);
    assert.equal(employeeRisks[0].quoteVerification?.pageHint, 1);

    const employeeAssessment = computeExplainableAssessment({
      risks: employeeRisks,
      missingProtections: [],
      completeness,
      contractType: 'EMPLOYMENT',
    });
    const employerAssessment = computeExplainableAssessment({
      risks: [
        {
          ...employeeRisks[1],
          severity: 'informational',
          clauseNature: 'mandatory_obligation',
          affectedParty: 'Employer / Company',
          title: 'IP Assignment Enforceability Check',
        },
      ],
      missingProtections: [],
      completeness,
      contractType: 'EMPLOYMENT',
    });

    assert.equal(employeeAssessment.overallRiskTier, 'CRITICAL');
    assert.notEqual(employeeAssessment.explainableScore, employerAssessment.explainableScore);
  });

  it('validates NDA, Freelance, Rental/Lease, and Tender fixtures end-to-end', () => {
    const fixtures = [
      {
        type: 'NDA' as const,
        text: `
          [Page 1]
          MUTUAL NON-DISCLOSURE AGREEMENT between Alpha LLC and Beta Inc.
          Confidential Information excludes publicly available information. Term is 2 years.
          Governing Law: State of Delaware. Signed by authorized representatives.
        `.repeat(3),
      },
      {
        type: 'FREELANCE' as const,
        text: `
          [Page 1]
          INDEPENDENT CONTRACTOR AGREEMENT. Contractor will build the web dashboard for $8,000.
          Client pays Net 60 upon unilateral subjective satisfaction. All background tools become Client IP.
          Signed on 2026-03-10.
        `.repeat(3),
      },
      {
        type: 'RENTAL_LEASE' as const,
        text: `
          [Page 1]
          RESIDENTIAL LEASE AGREEMENT between Landlord Realty and Tenant Sam.
          Monthly rent $2,200 due on the 1st. Security deposit $6,600 refundable within 90 days after deductions.
          Landlord may enter premises at any time without prior notice. Signed by both parties.
        `.repeat(3),
      },
      {
        type: 'TENDER' as const,
        text: `
          [Page 1]
          GOVERNMENT RFP NO. NIT-2026-88: Smart Grid Software Supply.
          Minimum Average Annual Turnover: $5,000,000 in last 3 FYs. EMD: $50,000.
          Employer reserves absolute discretion to reject any or all bids without assigning any reason.
          Submission Deadline: 2026-06-30. Pre-bid Clarification Deadline: 2026-06-10.
        `.repeat(2),
      },
    ];

    for (const fx of fixtures) {
      const comp = inspectDocumentCompleteness(fx.text);
      assert.equal(comp.canAnalyze, true, `Fixture ${fx.type} should be readable`);
      const assessment = computeExplainableAssessment({
        risks: [],
        missingProtections: [],
        completeness: comp,
        contractType: fx.type,
      });
      assert.equal(assessment.insufficientInformation, false);
    }
  });
});

describe('6. Clause Side-by-Side Diff & Revision Verification', () => {
  it('captures resolved uncapped liability, modified payment terms, and newly introduced unilateral modification', () => {
    const v1 = `
      1. Payment Terms. Client shall pay Contractor within 60 days of invoice receipt.

      2. Liability. Contractor shall have unlimited, uncapped liability for all direct and indirect damages.

      3. Confidentiality. Both parties shall maintain confidentiality for 3 years.
    `;
    const v2 = `
      1. Payment Terms. Client shall pay Contractor within 15 days of invoice receipt.

      2. Liability Cap. Contractor's aggregate liability shall not exceed total fees paid under this Agreement.

      3. Confidentiality. Both parties shall maintain confidentiality for 3 years.

      4. Unilateral Modification. Client may modify scope and fee rates at any time upon email notice.
    `;

    const diff = computeClauseSideBySideDiff(v1, v2);
    assert.ok(diff.stats.modified >= 1 || (diff.stats.added >= 1 && diff.stats.removed >= 1));
    assert.ok(
      diff.blocks.some(
        b =>
          b.kind === 'added' &&
          b.revisedText?.includes('Unilateral Modification')
      )
    );
    assert.ok(
      diff.blocks.some(
        b =>
          (b.kind === 'modified' || b.kind === 'removed') &&
          b.baseText?.includes('60 days')
      )
    );
  });
});

describe('7. Legacy v1 Report Compatibility & Exporters (.md and .ics)', () => {
  it('normalizes legacy v1 ClauseRisk[] reports without data loss', () => {
    const legacy = normalizeReportRecord({
      id: 'rep-v1',
      contractName: 'Legacy NDA',
      contractText: 'Mutual NDA sample text '.repeat(15),
      riskScore: 62,
      schemaVersion: 1,
      analysisJson: JSON.stringify([
        {
          clause: 'Confidentiality continues in perpetuity.',
          category: 'confidentiality',
          severity: 'medium',
          risk: 'No sunset period on non-trade-secret info.',
          alternative: 'Limit confidentiality term to 3 years.',
        },
      ]),
      createdAt: new Date('2026-01-15T10:00:00Z'),
      receipt: {
        txId: 'TX1234567890',
        amount: 100000,
        asset: 'ALGO',
        network: 'algorand-testnet',
        fromAddr: 'ADDR1',
        toAddr: 'ADDR2',
        createdAt: new Date('2026-01-15T10:00:00Z'),
      },
    });

    assert.equal(legacy.isLegacy, true);
    assert.equal(legacy.payload.risks.length, 1);
    assert.equal(legacy.payload.risks[0].categoryLabel, 'confidentiality');
  });

  it('builds Markdown exports and valid RFC 5545 .ics calendar reminders', () => {
    const legacy = normalizeReportRecord({
      id: 'rep-2',
      contractName: 'Service Agreement',
      contractText: 'Full service agreement text signed by both parties. '.repeat(10),
      riskScore: 45,
      schemaVersion: 1,
      analysisJson: '[]',
      createdAt: new Date('2026-02-01T00:00:00Z'),
    });

    const meta = {
      title: 'Service Agreement',
      contractType: 'SERVICE_MSA',
      lifecycleStage: 'ACTIVE',
      userRole: 'Service Provider',
    };

    const summaryMd = buildExecutiveSummaryMarkdown(meta, legacy.payload);
    assert.ok(summaryMd.includes('Executive Contract Summary'));

    const fullMd = buildComprehensiveReportMarkdown(meta, legacy.payload);
    assert.ok(fullMd.includes('Missing Protections'));

    const negMd = buildNegotiationPackageMarkdown(meta, {
      title: 'Negotiation Round 1',
      mode: 'CONTRACT_NEGOTIATION',
      consolidatedSummary: 'Request payment cap.',
      items: [],
      negotiationEmailDraft: 'Hi team,',
      amendmentRequestMemo: 'Section 1',
      disclaimer: 'Not legal advice.',
    });
    assert.ok(negMd.includes('Negotiation Round 1'));

    const tenderMd = buildTenderChecklistMarkdown(meta, legacy.payload, [
      {
        category: 'EMD_SECURITY',
        requirementTitle: 'Submit EMD',
        description: '$10k BG',
        clauseReference: 'Cl 4',
        isMandatory: true,
        matchStatus: 'MEETS',
        isCompleted: true,
      },
    ]);
    assert.ok(tenderMd.includes('Submit EMD'));

    const ics = buildObligationsICS('Service Agreement', [
      {
        id: 'ob-1',
        title: 'Renewal Notice Deadline',
        description: 'Send 30-day non-renewal notice',
        dueDate: '2026-12-31T00:00:00Z',
        status: 'CONFIRMED',
        clauseReference: 'Clause 8.2',
        reminderDaysBefore: 14,
        reminderEnabled: true,
      },
    ]);
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('TRIGGER:-P14D'));
    assert.ok(ics.includes('Renewal Notice Deadline'));
  });
});

describe('8. Prisma Migration Integrity & URL Resolution Guard', () => {
  it('prefers matching unpooled Neon URL and rejects mismatched unpooled URLs', async () => {
    const modPath = path.resolve(process.cwd(), 'scripts/resolve-db-url.mjs');
    const dynamicImport = new Function('u', 'return import(u)') as (
      u: string
    ) => Promise<{ resolveMigrationDatabaseUrl: (env?: Record<string, string | undefined>) => string }>;
    const { resolveMigrationDatabaseUrl } = await dynamicImport(
      `file:///${modPath.replace(/\\/g, '/')}`
    );

    const pooled = 'postgresql://neondb_owner:pass@ep-cool-rain-1234-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require';
    const unpooledMatch = 'postgresql://neondb_owner:pass@ep-cool-rain-1234.us-east-1.aws.neon.tech/neondb?sslmode=require';
    const unpooledOtherDb = 'postgresql://neondb_owner:pass@ep-other-9999.us-east-1.aws.neon.tech/otherdb?sslmode=require';

    assert.equal(
      resolveMigrationDatabaseUrl({
        DATABASE_URL: pooled,
        DATABASE_URL_UNPOOLED: unpooledMatch,
      }),
      unpooledMatch
    );

    assert.equal(
      resolveMigrationDatabaseUrl({
        DATABASE_URL: pooled,
        DATABASE_URL_UNPOOLED: unpooledOtherDb,
      }),
      pooled
    );

    assert.equal(resolveMigrationDatabaseUrl({}), '');
  });

  it('covers every Prisma schema model non-destructively across prisma/migrations', () => {
    const root = process.cwd();
    const lockPath = path.join(root, 'prisma', 'migrations', 'migration_lock.toml');
    assert.ok(fs.existsSync(lockPath), 'migration_lock.toml must exist');
    assert.ok(
      fs.readFileSync(lockPath, 'utf8').includes('provider = "postgresql"'),
      'migration_lock.toml must specify postgresql'
    );

    const schemaText = fs.readFileSync(path.join(root, 'prisma', 'schema.prisma'), 'utf8');
    const modelNames = [...schemaText.matchAll(/^model\s+([A-Za-z0-9_]+)\s*\{/gm)].map(
      m => m[1]
    );
    assert.ok(modelNames.length >= 15);

    const migrationsDir = path.join(root, 'prisma', 'migrations');
    const sqlFiles = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => path.join(migrationsDir, d.name, 'migration.sql'))
      .filter(p => fs.existsSync(p));

    assert.ok(sqlFiles.length >= 2, 'Expected baseline and v2 migration files');

    const combinedSql = sqlFiles.map(p => fs.readFileSync(p, 'utf8')).join('\n');

    for (const model of modelNames) {
      const tableRegex = new RegExp(`CREATE TABLE(?: IF NOT EXISTS)?\\s+"${model}"`, 'i');
      assert.ok(
        tableRegex.test(combinedSql),
        `Migration SQL must create table "${model}"`
      );
    }

    assert.ok(!/\bDROP\s+TABLE\b/i.test(combinedSql), 'No DROP TABLE allowed in migrations');
    assert.ok(!/\bDROP\s+COLUMN\b/i.test(combinedSql), 'No DROP COLUMN allowed in migrations');
    assert.ok(!/\bTRUNCATE\b/i.test(combinedSql), 'No TRUNCATE allowed in migrations');
  });
});

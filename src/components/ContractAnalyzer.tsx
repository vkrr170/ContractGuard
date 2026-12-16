'use client';

import { useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import PaywallModal from '@/components/PaywallModal';
import { previewAndRedactText } from '@/lib/redaction';
import { inspectDocumentCompleteness } from '@/lib/document-inspector';
import {
  connectPeraWallet,
  executeAlgorandX402Payment,
} from '@/lib/wallet-client';
import type { X402Challenge } from '@/lib/algorand';
import {
  CONTRACT_TYPES,
  type BusinessProfile,
  type ContractContextInput,
  type ContractContextPrecheck,
  type ContractType,
  type DocumentCompletenessReport,
  type DocumentForm,
  type RetentionMode,
} from '@/lib/types';

interface Props {
  initialAlgoAddress?: string;
  defaultRetentionMode?: RetentionMode;
  defaultBusinessProfile?: BusinessProfile | null;
}

export default function ContractAnalyzer({
  initialAlgoAddress = '',
  defaultRetentionMode = 'PERMANENT',
  defaultBusinessProfile = null,
}: Props) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Document, Multi-file & Privacy State
  const [tab, setTab] = useState<'upload' | 'paste'>('upload');
  const [contractName, setContractName] = useState('');
  const [rawText, setRawText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [extracting, setExtracting] = useState(false);
  const [completeness, setCompleteness] =
    useState<DocumentCompletenessReport | null>(null);

  // Privacy & Redaction (client-side before AI)
  const [retentionMode, setRetentionMode] =
    useState<RetentionMode>(defaultRetentionMode);
  const [showRedactor, setShowRedactor] = useState(false);
  const [redactEmails, setRedactEmails] = useState(true);
  const [redactPhones, setRedactPhones] = useState(true);
  const [redactTaxIds, setRedactTaxIds] = useState(true);
  const [redactBank, setRedactBank] = useState(true);
  const [customRedactTerms, setCustomRedactTerms] = useState('');
  const [wasRedacted, setWasRedacted] = useState(false);
  const [redactionStats, setRedactionStats] = useState<string>('');

  // Step 2: Context Confirmation & Tender Profile
  const [prechecking, setPrechecking] = useState(false);
  const [precheck, setPrecheck] = useState<ContractContextPrecheck | null>(null);
  const [contractType, setContractType] = useState<ContractType>('GENERAL');
  const [documentForm, setDocumentForm] = useState<DocumentForm>('DRAFT');
  const [userPartyName, setUserPartyName] = useState('');
  const [userRole, setUserRole] = useState('');
  const [customRoleMode, setCustomRoleMode] = useState(false);
  const [governingLaw, setGoverningLaw] = useState('Not specified');
  const [jurisdiction, setJurisdiction] = useState('Not specified');
  const [purpose, setPurpose] = useState('');
  const [userConcerns, setUserConcerns] = useState('');
  const [includeBusinessProfile, setIncludeBusinessProfile] = useState(
    Boolean(defaultBusinessProfile)
  );
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(
    defaultBusinessProfile || {
      entityName: '',
      entityType: 'Private Limited / LLC',
      annualTurnover: '',
      registrations: [],
      certifications: [],
      pastProjectSummary: '',
      blacklistedOrDebarred: false,
    }
  );

  // Wallet & x402 State (wallet connection deferred until payment)
  const [algoAddress, setAlgoAddress] = useState(initialAlgoAddress);
  const [walletConnecting, setWalletConnecting] = useState(false);
  const [challenge, setChallenge] = useState<X402Challenge | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [recoverableSessionId, setRecoverableSessionId] = useState<string | null>(
    null
  );

  const handleFilesSelected = async (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;
    setFiles(arr);
    if (!contractName) {
      setContractName(arr[0].name.replace(/\.[^.]+$/, ''));
    }
    setError('');
    setExtracting(true);
    setStatus('Inspecting document readability and extracting text…');
    try {
      const form = new FormData();
      arr.forEach(f => form.append('files', f));
      const res = await fetch('/api/extract-text', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Extraction failed');
      setRawText(data.text);
      setCompleteness(data.completeness);
      setWasRedacted(false);
      setRedactionStats('');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to extract document');
    } finally {
      setExtracting(false);
      setStatus('');
    }
  };

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (e.dataTransfer.files?.length) {
        handleFilesSelected(e.dataTransfer.files);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contractName]
  );

  const applyClientRedaction = () => {
    const terms = customRedactTerms
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map((term, i) => ({ term, replacement: `[PARTY_${i + 1}]` }));

    const result = previewAndRedactText(rawText, {
      redactEmails,
      redactPhones,
      redactTaxAndGovIds: redactTaxIds,
      redactBankDetails: redactBank,
      customTerms: terms,
    });

    setRawText(result.redactedText);
    setWasRedacted(result.totalReplacements > 0);
    const summary = Object.entries(result.breakdown)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    setRedactionStats(
      result.totalReplacements > 0
        ? `Redacted ${result.totalReplacements} item(s) locally in browser (${summary}).`
        : 'No matching sensitive patterns found.'
    );
  };

  const handleRunPrecheck = async () => {
    setError('');
    const currentCompleteness =
      completeness || inspectDocumentCompleteness(rawText);
    setCompleteness(currentCompleteness);

    if (!currentCompleteness.canAnalyze) {
      setError(
        currentCompleteness.warnings[0]?.message ||
          'Document is unreadable or too short for analysis.'
      );
      return;
    }

    setPrechecking(true);
    setStatus('Running free AI context detection & preview…');
    try {
      const res = await fetch('/api/contracts/precheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText,
          completeness: currentCompleteness,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pre-check failed');

      setCompleteness(data.completeness);
      if (data.recoverableSession?.id) {
        setRecoverableSessionId(data.recoverableSession.id);
      }

      if (data.precheck) {
        const pc = data.precheck as ContractContextPrecheck;
        setPrecheck(pc);
        setContractType(pc.detectedContractType);
        setDocumentForm(pc.documentForm);
        setGoverningLaw(pc.governingLaw.value);
        setJurisdiction(pc.jurisdiction.value);
        setPurpose(pc.purpose);

        if (!pc.isRoleAmbiguous && pc.candidateUserRoles.length === 1) {
          setUserRole(pc.candidateUserRoles[0]);
          setCustomRoleMode(false);
          if (pc.parties.length === 1) {
            setUserPartyName(pc.parties[0].name);
          } else {
            setUserPartyName('');
          }
        } else {
          // Do not assume user's role or party when ambiguous
          setUserRole('');
          setUserPartyName('');
          setCustomRoleMode(false);
        }
      } else {
        setUserRole('');
        setUserPartyName('');
        setCustomRoleMode(false);
        if (data.precheckError) {
          setError(
            `AI context pre-check unavailable: ${data.precheckError}. You can continue by entering the contract details manually.`
          );
        }
      }

      setStep(2);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Context pre-check failed');
    } finally {
      setPrechecking(false);
      setStatus('');
    }
  };

  const submitAnalysis = async (opts?: {
    paymentHeader?: string;
    paymentSessionId?: string;
  }) => {
    setAnalyzing(true);
    setError('');
    setStatus('Preparing context-aware analysis…');

    const context: ContractContextInput = {
      contractType,
      parties: precheck?.parties || [],
      userPartyName: userPartyName || 'User',
      userRole:
        userRole || CONTRACT_TYPES[contractType].commonRoles[0] || 'Reviewer',
      governingLaw: governingLaw || 'Not specified',
      jurisdiction: jurisdiction || 'Not specified',
      purpose: purpose || contractName || 'Contract Review',
      documentForm:
        contractType === 'TENDER' ? 'TENDER_DOCUMENT' : documentForm,
      userConcerns,
    };

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (opts?.paymentHeader) headers['x-payment'] = opts.paymentHeader;

      const res = await fetch('/api/public/x402/analyze', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: rawText,
          contractName:
            contractName.trim() ||
            files[0]?.name.replace(/\.[^.]+$/, '') ||
            'Untitled Contract',
          fileName: files.map(f => f.name).join(', ') || undefined,
          supportingDocs: files.slice(1).map(f => f.name),
          completeness,
          wasRedacted,
          retentionMode,
          context,
          businessProfile:
            contractType === 'TENDER' &&
            includeBusinessProfile &&
            businessProfile.entityName
              ? businessProfile
              : null,
          paymentSessionId: opts?.paymentSessionId,
        }),
      });

      if (res.status === 402) {
        const data = await res.json();
        const c = data.accepts?.[0] as X402Challenge | undefined;
        if (!c) {
          throw new Error(data.error || 'Payment verification failed');
        }
        setChallenge(c);
        setStatus('');
        setAnalyzing(false);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        if (data.recoverable && data.paymentSessionId) {
          setRecoverableSessionId(data.paymentSessionId);
        }
        throw new Error(data.error || 'Analysis failed');
      }

      setStatus('Analysis complete! Opening workspace…');
      router.push(`/workspaces/${data.workspaceId}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Analysis failed');
      setAnalyzing(false);
      setStatus('');
    }
  };

  const handlePayAndAnalyze = async () => {
    if (!challenge || !algoAddress) return;
    const activeChallenge = challenge;
    setChallenge(null);
    setAnalyzing(true);
    try {
      const proof = await executeAlgorandX402Payment({
        challenge: activeChallenge,
        senderAddress: algoAddress,
        onStatus: msg => setStatus(msg),
      });
      await submitAnalysis({ paymentHeader: JSON.stringify(proof) });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Payment failed');
      setAnalyzing(false);
      setStatus('');
    }
  };

  const typeMeta = CONTRACT_TYPES[contractType];

  return (
    <div className="flex-col gap-4">
      {/* Stepper */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          className={`btn btn-sm ${step === 1 ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setStep(1)}
        >
          1. Document, Completeness & Privacy
        </button>
        <span className="text-muted">→</span>
        <button
          type="button"
          className={`btn btn-sm ${step === 2 ? 'btn-primary' : 'btn-ghost'}`}
          disabled={!rawText.trim()}
          onClick={() => setStep(2)}
        >
          2. Context Confirmation, Role & Analysis
        </button>
      </div>

      {/* STEP 1 */}
      {step === 1 && (
        <div className="card">
          <div className="form-group">
            <label className="form-label" htmlFor="contract-name">
              Workspace / Contract Name
            </label>
            <input
              id="contract-name"
              className="form-input"
              placeholder="e.g. Senior Engineer Offer — Acme Labs"
              value={contractName}
              onChange={e => setContractName(e.target.value)}
            />
          </div>

          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${tab === 'upload' ? 'active' : ''}`}
              onClick={() => setTab('upload')}
            >
              📎 Upload PDF / DOCX / Supporting Docs
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'paste' ? 'active' : ''}`}
              onClick={() => setTab('paste')}
            >
              📝 Paste or Edit Extracted Text
            </button>
          </div>

          {tab === 'upload' && (
            <>
              <div
                id="upload-zone"
                className={`upload-zone ${dragging ? 'dragging' : ''}`}
                onClick={() => fileRef.current?.click()}
                onDragOver={e => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                {files.length > 0 ? (
                  <div>
                    <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📄</div>
                    <p className="text-sm">
                      <strong>{files.map(f => f.name).join(' + ')}</strong>
                    </p>
                    <p className="text-xs text-muted mt-1">
                      Click or drop to replace or add supporting annexures/corrigenda together
                    </p>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>📁</div>
                    <p className="text-sm">
                      Drop <strong>PDF, DOCX, or TXT</strong> files here (you can select multiple files to include annexures or corrigenda)
                    </p>
                  </div>
                )}
              </div>
              <input
                id="file-input"
                ref={fileRef}
                type="file"
                multiple
                accept=".pdf,.docx,.doc,.txt,.md"
                onChange={e =>
                  e.target.files && handleFilesSelected(e.target.files)
                }
              />
            </>
          )}

          {(tab === 'paste' || rawText) && (
            <div className="form-group mt-3">
              <label className="form-label" htmlFor="contract-text">
                Document Text ({rawText.split(/\s+/).filter(Boolean).length} words)
              </label>
              <textarea
                id="contract-text"
                className="form-input"
                placeholder="Paste contract or tender text here…"
                value={rawText}
                onChange={e => {
                  setRawText(e.target.value);
                  setCompleteness(null);
                }}
              />
            </div>
          )}

          {/* Completeness Report */}
          {completeness && (
            <div
              className={`alert mt-3 ${
                !completeness.canAnalyze
                  ? 'alert-danger'
                  : completeness.status === 'PARTIAL_WARNINGS'
                    ? 'alert-warning'
                    : 'alert-success'
              }`}
            >
              <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                Document Completeness: {completeness.status.replace('_', ' ')} (
                {completeness.wordCount} words · ~{completeness.estimatedPages} page(s))
              </div>
              {completeness.warnings.length === 0 ? (
                <p className="text-xs">No missing pages or unreadable scans detected.</p>
              ) : (
                <ul style={{ paddingLeft: '1.1rem' }} className="text-xs">
                  {completeness.warnings.map((w, i) => (
                    <li key={i}>
                      {w.message}
                      {w.details?.length ? ` (${w.details.join(', ')})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Privacy, Retention & Redaction Controls */}
          <div className="card card-sm mt-4" style={{ background: 'rgba(255,255,255,0.02)' }}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <strong className="text-sm">Privacy & Retention Options</strong>
                <p className="text-xs text-muted">
                  Documents are processed by Google Gemini (`store: false`) and never stored on the Algorand blockchain.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowRedactor(v => !v)}
              >
                {showRedactor ? 'Hide PII Redactor' : 'Redact Sensitive Info Before AI'}
              </button>
            </div>

            <div className="grid-2 mt-3">
              <label
                className="flex items-start gap-2 text-xs"
                style={{
                  padding: '0.65rem',
                  borderRadius: '0.5rem',
                  border:
                    retentionMode === 'PERMANENT'
                      ? '1px solid var(--accent)'
                      : '1px solid var(--border)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="retention"
                  checked={retentionMode === 'PERMANENT'}
                  onChange={() => setRetentionMode('PERMANENT')}
                />
                <div>
                  <strong>Save to Contract Workspace (Recommended)</strong>
                  <div className="text-muted">
                    Retains text for version comparisons, AI Assistant Q&A, and obligation reminders. You can purge or delete anytime.
                  </div>
                </div>
              </label>

              <label
                className="flex items-start gap-2 text-xs"
                style={{
                  padding: '0.65rem',
                  borderRadius: '0.5rem',
                  border:
                    retentionMode === 'EPHEMERAL'
                      ? '1px solid var(--accent)'
                      : '1px solid var(--border)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="retention"
                  checked={retentionMode === 'EPHEMERAL'}
                  onChange={() => setRetentionMode('EPHEMERAL')}
                />
                <div>
                  <strong>Temporary Analysis (Do Not Retain Original Text)</strong>
                  <div className="text-muted">
                    Saves your risk report and receipts, then immediately purges the raw document text from our database.
                  </div>
                </div>
              </label>
            </div>

            {showRedactor && (
              <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                <div className="flex items-center gap-4 flex-wrap text-xs mb-2">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={redactEmails}
                      onChange={e => setRedactEmails(e.target.checked)}
                    />{' '}
                    Emails
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={redactPhones}
                      onChange={e => setRedactPhones(e.target.checked)}
                    />{' '}
                    Phone Numbers
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={redactTaxIds}
                      onChange={e => setRedactTaxIds(e.target.checked)}
                    />{' '}
                    Tax / Gov IDs (PAN/SSN/GSTIN)
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={redactBank}
                      onChange={e => setRedactBank(e.target.checked)}
                    />{' '}
                    Bank / IBAN / Account Numbers
                  </label>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <input
                    className="form-input"
                    style={{ flex: 1, minWidth: '220px' }}
                    placeholder="Optional custom terms to mask (comma-separated, e.g. John Doe, $185,000)"
                    value={customRedactTerms}
                    onChange={e => setCustomRedactTerms(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={!rawText}
                    onClick={applyClientRedaction}
                  >
                    Apply Browser-Side Redaction
                  </button>
                </div>
                {redactionStats && (
                  <p className="text-xs mt-2" style={{ color: '#6ee7b7' }}>
                    {redactionStats}
                  </p>
                )}
              </div>
            )}
          </div>

          {error && <p className="form-error mt-3">{error}</p>}
          {status && (
            <div className="status-bar mt-3">
              <span className="spinner" /> {status}
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary btn-lg w-full mt-4"
            disabled={extracting || prechecking || rawText.trim().length < 50}
            onClick={handleRunPrecheck}
          >
            {prechecking
              ? 'Detecting Parties & Contract Context…'
              : 'Continue to Free Context Confirmation →'}
          </button>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="card">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                Confirm Context & Perspective Before Paid Analysis
              </h2>
              <p className="text-xs text-muted">
                Every risk, summary, and negotiation strategy is evaluated from the perspective of the party you represent.
              </p>
            </div>
            <span className="badge badge-info">
              Free Preview · {precheck?.estimatedSections ?? '—'} section(s)
            </span>
          </div>

          {precheck && (
            <div className="alert alert-info mb-4 text-xs">
              <strong>Auto-Detected Topics Preview:</strong>{' '}
              {precheck.keyTopicsPreview.join(' · ') || 'General clauses'} —{' '}
              {precheck.previewNote}
            </div>
          )}

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Contract Type</label>
              <select
                className="form-input"
                value={contractType}
                onChange={e => {
                  const next = e.target.value as ContractType;
                  setContractType(next);
                  setUserRole('');
                  setCustomRoleMode(false);
                  if (next === 'TENDER') setDocumentForm('TENDER_DOCUMENT');
                }}
              >
                {Object.values(CONTRACT_TYPES).map(ct => (
                  <option key={ct.id} value={ct.id}>
                    {ct.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Document Stage</label>
              <select
                className="form-input"
                value={documentForm}
                onChange={e => setDocumentForm(e.target.value as DocumentForm)}
              >
                <option value="DRAFT">Draft / Proposed Agreement</option>
                <option value="SIGNED_AGREEMENT">Signed / Executed Agreement</option>
                <option value="TENDER_DOCUMENT">Tender / RFP / RFQ Document</option>
              </select>
            </div>

            {(() => {
              const roleChoices = Array.from(
                new Set([
                  ...(precheck?.candidateUserRoles || []),
                  ...typeMeta.commonRoles,
                ])
              );
              const isListedRole = Boolean(userRole && roleChoices.includes(userRole));
              const selectValue = customRoleMode
                ? '__custom__'
                : isListedRole
                  ? userRole
                  : userRole
                    ? '__custom__'
                    : '';

              return (
                <div className="form-group">
                  <label className="form-label" htmlFor="user-role-select">
                    Who Do You Represent? (Role) *
                  </label>
                  <select
                    id="user-role-select"
                    className="form-input"
                    value={selectValue}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setCustomRoleMode(true);
                        if (isListedRole) setUserRole('');
                      } else {
                        setCustomRoleMode(false);
                        setUserRole(val);
                      }
                    }}
                  >
                    <option value="">— Select who you represent (Required) —</option>
                    {roleChoices.map(r => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    <option value="__custom__">Other / Custom Role…</option>
                  </select>
                  {(customRoleMode || (Boolean(userRole) && !isListedRole)) && (
                    <input
                      className="form-input mt-2"
                      value={userRole}
                      onChange={e => setUserRole(e.target.value)}
                      placeholder="Enter your exact role (e.g. Sub-Lessee, Guarantor, Co-Founder)"
                    />
                  )}
                </div>
              );
            })()}

            <div className="form-group">
              <label className="form-label">Your Party / Entity Name</label>
              <input
                className="form-input"
                value={userPartyName}
                onChange={e => setUserPartyName(e.target.value)}
                placeholder="e.g. Jane Doe or Acme Services LLC"
              />
              {precheck && precheck.parties.length > 0 && (
                <div className="flex gap-1 flex-wrap mt-1">
                  {precheck.parties.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.7rem', padding: '0.18rem 0.5rem' }}
                      onClick={() => {
                        setUserPartyName(p.name);
                        if (p.roleLabel) {
                          setUserRole(p.roleLabel);
                          setCustomRoleMode(false);
                        }
                      }}
                    >
                      Use: {p.name} ({p.roleLabel})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Governing Law</label>
              <input
                className="form-input"
                value={governingLaw}
                onChange={e => setGoverningLaw(e.target.value)}
                placeholder="Not specified"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Jurisdiction / Courts</label>
              <input
                className="form-input"
                value={jurisdiction}
                onChange={e => setJurisdiction(e.target.value)}
                placeholder="Not specified"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Contract Purpose</label>
            <input
              className="form-input"
              value={purpose}
              onChange={e => setPurpose(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">
              Specific Concerns or Priorities (optional)
            </label>
            <textarea
              className="form-input"
              style={{ minHeight: '75px' }}
              value={userConcerns}
              onChange={e => setUserConcerns(e.target.value)}
              placeholder="e.g. Check whether I can keep side freelance projects, or verify liability cap & payment holdbacks."
            />
          </div>

          {/* Optional Tender Business Profile */}
          {contractType === 'TENDER' && (
            <div className="card card-sm mb-4" style={{ background: 'rgba(14,165,233,0.05)' }}>
              <label className="flex items-center gap-2 text-sm" style={{ fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeBusinessProfile}
                  onChange={e => setIncludeBusinessProfile(e.target.checked)}
                />
                Include Applicant Business Profile for Instant Tender Eligibility Matching
              </label>

              {includeBusinessProfile && (
                <div className="grid-3 mt-3">
                  <div className="form-group">
                    <label className="form-label">Company Name</label>
                    <input
                      className="form-input"
                      value={businessProfile.entityName}
                      onChange={e =>
                        setBusinessProfile({
                          ...businessProfile,
                          entityName: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Annual Turnover</label>
                    <input
                      className="form-input"
                      value={businessProfile.annualTurnover || ''}
                      onChange={e =>
                        setBusinessProfile({
                          ...businessProfile,
                          annualTurnover: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Years in Operation</label>
                    <input
                      type="number"
                      className="form-input"
                      value={businessProfile.yearsInOperation ?? ''}
                      onChange={e =>
                        setBusinessProfile({
                          ...businessProfile,
                          yearsInOperation: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Clear Cost Disclosure */}
          <div className="alert alert-info mb-4 flex items-center justify-between flex-wrap gap-2">
            <div>
              <strong>Analysis Cost:</strong> 0.10 ALGO via x402 ·{' '}
              <span className="badge badge-testnet">Algorand TestNet</span>
              <div className="text-xs text-muted mt-1">
                Includes Executive Summary, Risk Findings, Missing Protections, Action Plan, Obligations & Workspace tools. Reopening reports is always free.
              </div>
            </div>
          </div>

          {error && <p className="form-error mb-3">{error}</p>}
          {status && (
            <div className="status-bar mb-3">
              <span className="spinner" /> {status}
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={analyzing}
              onClick={() => setStep(1)}
            >
              ← Back
            </button>

            <button
              id="analyze-btn"
              type="button"
              className="btn btn-primary btn-lg"
              style={{ flex: 1 }}
              disabled={analyzing || !userRole.trim()}
              onClick={() => submitAnalysis()}
            >
              {analyzing
                ? 'Running Analysis…'
                : contractType === 'TENDER'
                  ? 'Analyze Tender Document (0.10 ALGO via x402)'
                  : 'Run Full Risk Assessment (0.10 ALGO via x402)'}
            </button>

            {!userRole.trim() && (
              <span className="text-xs text-muted">
                Select who you represent above to enable analysis.
              </span>
            )}

            {recoverableSessionId && (
              <button
                type="button"
                className="btn btn-success btn-lg"
                disabled={analyzing}
                onClick={() =>
                  submitAnalysis({ paymentSessionId: recoverableSessionId })
                }
              >
                Resume Paid Analysis (Free Retry)
              </button>
            )}
          </div>
        </div>
      )}

      {challenge && (
        <PaywallModal
          challenge={challenge}
          algoAddress={algoAddress}
          connecting={walletConnecting}
          onPay={handlePayAndAnalyze}
          onCancel={() => {
            setChallenge(null);
            setAnalyzing(false);
          }}
          onConnectWallet={async () => {
            setWalletConnecting(true);
            try {
              const addr = await connectPeraWallet();
              setAlgoAddress(addr);
            } finally {
              setWalletConnecting(false);
            }
          }}
        />
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { BusinessProfile, RetentionMode } from '@/lib/types';

export default function PrivacyProfileClient({
  initialRetentionMode,
  initialReminderDays,
  initialBusinessProfile,
}: {
  initialRetentionMode: RetentionMode;
  initialReminderDays: number;
  initialBusinessProfile: BusinessProfile | null;
}) {
  const router = useRouter();
  const [retentionMode, setRetentionMode] =
    useState<RetentionMode>(initialRetentionMode);
  const [reminderDays, setReminderDays] = useState(initialReminderDays);
  const [profile, setProfile] = useState<BusinessProfile>(
    initialBusinessProfile || {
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
    (initialBusinessProfile?.registrations || []).join(', ')
  );
  const [certInput, setCertInput] = useState(
    (initialBusinessProfile?.certifications || []).join(', ')
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const cleanedProfile = profile.entityName.trim()
        ? {
            ...profile,
            registrations: regInput
              .split(',')
              .map(s => s.trim())
              .filter(Boolean),
            certifications: certInput
              .split(',')
              .map(s => s.trim())
              .filter(Boolean),
          }
        : null;

      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessProfile: cleanedProfile,
          privacyPrefs: {
            defaultRetentionMode: retentionMode,
            defaultReminderDays: reminderDays,
          },
        }),
      });
      if (res.ok) {
        setMessage('Preferences and Business Profile saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteScope = async (scope: 'raw_texts' | 'all_contracts') => {
    const confirmText =
      scope === 'raw_texts'
        ? 'Purge stored raw contract text across ALL your workspaces and reports? Structured reports and receipts will remain.'
        : 'Delete ALL contract workspaces, versions, reports, obligations, and chat history permanently?';
    if (!confirm(confirmText)) return;

    const res = await fetch(`/api/profile?scope=${scope}`, { method: 'DELETE' });
    if (res.ok) {
      setMessage(
        scope === 'raw_texts'
          ? 'All stored raw contract texts have been purged.'
          : 'All contract workspaces and reports have been deleted.'
      );
      router.refresh();
    }
  };

  return (
    <div className="flex-col gap-6">
      {/* Transparent Privacy Architecture */}
      <div className="card">
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.75rem' }}>
          Data Confidentiality, AI Processing & Blockchain Disclosure
        </h2>

        <div className="grid-2 text-sm text-2">
          <div>
            <h3 className="text-sm mb-1" style={{ fontWeight: 700, color: 'var(--text)' }}>
              1. What Information Is Collected & Stored
            </h3>
            <p className="text-xs text-muted mb-3">
              Account identity (name, email), optional Pera Wallet address, contract metadata (type, parties, lifecycle stage, obligations), structured AI reports, and Algorand payment receipts. Unless you choose Temporary (Ephemeral) Analysis, uploaded document text is stored in PostgreSQL so you can compare versions and ask the Workspace AI Assistant questions.
            </p>

            <h3 className="text-sm mb-1" style={{ fontWeight: 700, color: 'var(--text)' }}>
              2. What Is Shared With the AI Provider
            </h3>
            <p className="text-xs text-muted">
              Contract text (after any browser-side PII redaction you apply) and your confirmed context are transmitted over HTTPS to Google Gemini (`gemini-4-hydrogen`) via the Interactions API with <code>store: false</code> so ContractGuard opts out of remote interaction storage. We do not claim processing is offline or strictly local once submitted for AI analysis.
            </p>
          </div>

          <div>
            <h3 className="text-sm mb-1" style={{ fontWeight: 700, color: 'var(--text)' }}>
              3. Strictly No Confidential Data On-Chain
            </h3>
            <p className="text-xs text-muted mb-3">
              Algorand is a public ledger. ContractGuard NEVER writes contract text, filenames, party names, PII, or legal risk findings onto the blockchain. On-chain transactions contain only the payment transfer and a random x402 replay-protection nonce.
            </p>

            <h3 className="text-sm mb-1" style={{ fontWeight: 700, color: 'var(--text)' }}>
              4. Retention & Right to Delete
            </h3>
            <p className="text-xs text-muted">
              You can run Temporary (Ephemeral) analyses, redact sensitive fields locally in your browser before transmission, purge stored raw text from any workspace or across your account, or permanently delete workspaces and reports below.
            </p>
          </div>
        </div>
      </div>

      {/* Preferences & Business Profile Form */}
      <form className="card" onSubmit={handleSave}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.75rem' }}>
          Default Privacy Preferences & Tender Business Profile
        </h2>

        <div className="grid-2 mb-4">
          <div className="form-group">
            <label className="form-label">Default Document Retention Mode</label>
            <select
              className="form-input"
              value={retentionMode}
              onChange={e => setRetentionMode(e.target.value as RetentionMode)}
            >
              <option value="PERMANENT">
                Save to Contract Workspace (enables version diff & AI chat)
              </option>
              <option value="EPHEMERAL">
                Temporary Analysis (purge raw text immediately after analysis)
              </option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Default Deadline Reminder (Days Before)</label>
            <input
              type="number"
              min={0}
              max={180}
              className="form-input"
              value={reminderDays}
              onChange={e => setReminderDays(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="divider" />
        <h3 className="text-sm mb-2" style={{ fontWeight: 700 }}>
          Reusable Applicant Business Profile (For Tender Qualification Checks)
        </h3>
        <div className="grid-3">
          <div className="form-group">
            <label className="form-label">Entity Name</label>
            <input
              className="form-input"
              value={profile.entityName}
              onChange={e => setProfile({ ...profile, entityName: e.target.value })}
              placeholder="Acme Solutions Pvt Ltd"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Entity Type</label>
            <input
              className="form-input"
              value={profile.entityType}
              onChange={e => setProfile({ ...profile, entityType: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Years in Operation</label>
            <input
              type="number"
              className="form-input"
              value={profile.yearsInOperation ?? ''}
              onChange={e =>
                setProfile({
                  ...profile,
                  yearsInOperation: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </div>
          <div className="form-group">
            <label className="form-label">Annual Turnover</label>
            <input
              className="form-input"
              value={profile.annualTurnover || ''}
              onChange={e =>
                setProfile({ ...profile, annualTurnover: e.target.value })
              }
            />
          </div>
          <div className="form-group">
            <label className="form-label">Registrations (comma-separated)</label>
            <input
              className="form-input"
              value={regInput}
              onChange={e => setRegInput(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Certifications (comma-separated)</label>
            <input
              className="form-input"
              value={certInput}
              onChange={e => setCertInput(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Past Experience Summary</label>
          <textarea
            className="form-input"
            style={{ minHeight: '80px' }}
            value={profile.pastProjectSummary}
            onChange={e =>
              setProfile({ ...profile, pastProjectSummary: e.target.value })
            }
          />
        </div>

        {message && <div className="alert alert-success mb-3 text-xs">{message}</div>}

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save Privacy & Business Profile'}
        </button>
      </form>

      {/* Self-Service Data Deletion */}
      <div className="card">
        <h2 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.5rem' }}>
          Delete Your Stored Data
        </h2>
        <p className="text-xs text-muted mb-3">
          Control how long raw contract documents stay stored in ContractGuard.
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => handleDeleteScope('raw_texts')}
          >
            Purge All Stored Raw Contract Texts (Keep Reports)
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => handleDeleteScope('all_contracts')}
          >
            Delete All Workspaces, Versions & Reports
          </button>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CONTRACT_TYPES,
  RECOMMENDATION_LABELS,
  type OverallRecommendation,
} from '@/lib/types';

interface DashboardWorkspace {
  id: string;
  title: string;
  contractType: string;
  contractTypeLabel: string;
  lifecycleStage: string;
  userPartyName: string | null;
  userRole: string | null;
  retentionMode: string;
  isArchived: boolean;
  updatedAt: string;
  versionCount: number;
  reportCount: number;
  comparisonCount: number;
  openObligationCount: number;
  criticalCount: number;
  highCount: number;
  latestVersion: { id: string; versionLabel: string; createdAt: string } | null;
  latestReport: {
    id: string;
    riskScore: number;
    overallVerdict: string | null;
    confidenceLevel: string | null;
    createdAt: string;
    criticalCount: number;
    highCount: number;
    missingCount: number;
  } | null;
}

interface DashboardPayload {
  workspaces: DashboardWorkspace[];
  summary: {
    totalContracts: number;
    underReviewCount: number;
    requiringActionCount: number;
    activeCount: number;
    criticalUnresolvedRisks: number;
    upcomingDeadlinesCount: number;
    recentRevisionsCount: number;
  };
  upcomingDeadlines: Array<{
    id: string;
    title: string;
    category: string;
    dueDate: string;
    status: string;
    workspace: { id: string; title: string; contractType: string };
  }>;
  tenderDeadlines: Array<{
    id: string;
    title: string;
    dueDate: string;
    workspace: { id: string; title: string };
  }>;
  recoverableSessions: Array<{
    id: string;
    purpose: string;
    txId: string | null;
    amount: number;
    errorMessage: string | null;
    paidAt: string | null;
  }>;
  standaloneLegacyReports: Array<{
    id: string;
    contractName: string;
    riskScore: number;
    createdAt: string;
  }>;
}

export default function DashboardClient({
  initialData,
}: {
  initialData: DashboardPayload;
}) {
  const router = useRouter();
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (typeFilter) params.set('type', typeFilter);
    if (showArchived) params.set('archived', 'true');
    const res = await fetch(`/api/workspaces?${params.toString()}`);
    if (res.ok) {
      setData(await res.json());
    }
  }, [search, typeFilter, showArchived]);

  useEffect(() => {
    const t = setTimeout(() => {
      load();
    }, 200);
    return () => clearTimeout(t);
  }, [load]);

  const promoteLegacy = async (reportId: string) => {
    setPromotingId(reportId);
    try {
      const res = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ legacyReportId: reportId }),
      });
      const json = await res.json();
      if (res.ok && json.workspaceId) {
        router.push(`/workspaces/${json.workspaceId}`);
      }
    } finally {
      setPromotingId(null);
    }
  };

  const { summary } = data;

  return (
    <div className="flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, marginBottom: '0.25rem' }}>
            Contract Decision Workspace
          </h1>
          <p className="text-sm text-muted">
            Understand terms, assess role-specific risks, negotiate redlines, verify revisions, and track deadlines.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/history" className="btn btn-ghost">
            All Reports
          </Link>
          <Link href="/workspaces/new" className="btn btn-primary">
            + Analyze New Contract / Tender
          </Link>
        </div>
      </div>

      {/* Payment Recovery Banner */}
      {data.recoverableSessions.length > 0 && (
        <div className="alert alert-warning">
          <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
            Paid Analysis Ready for Free Recovery ({data.recoverableSessions.length})
          </div>
          <p className="text-xs mb-2">
            An on-chain payment succeeded, but AI processing was interrupted. Re-upload the same document in &ldquo;+ Analyze New Contract&rdquo; to resume automatically at zero additional cost.
          </p>
          {data.recoverableSessions.map(s => (
            <div key={s.id} className="text-xs font-mono">
              Tx: {s.txId?.slice(0, 12)}… · {(s.amount / 1_000_000).toFixed(2)} ALGO ·{' '}
              {s.errorMessage || s.purpose}
            </div>
          ))}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid-kpi">
        <div className="card card-sm">
          <div className="text-xs text-muted">TOTAL CONTRACTS</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{summary.totalContracts}</div>
        </div>
        <div className="card card-sm">
          <div className="text-xs text-muted">UNDER REVIEW</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#7dd3fc' }}>
            {summary.underReviewCount}
          </div>
        </div>
        <div className="card card-sm">
          <div className="text-xs text-muted">REQUIRING ACTION</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fdba74' }}>
            {summary.requiringActionCount}
          </div>
        </div>
        <div className="card card-sm">
          <div className="text-xs text-muted">ACTIVE CONTRACTS</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#6ee7b7' }}>
            {summary.activeCount}
          </div>
        </div>
        <div className="card card-sm">
          <div className="text-xs text-muted">CRITICAL RISKS</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fca5a5' }}>
            {summary.criticalUnresolvedRisks}
          </div>
        </div>
        <div className="card card-sm">
          <div className="text-xs text-muted">UPCOMING DEADLINES</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fde047' }}>
            {summary.upcomingDeadlinesCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card card-sm flex items-center gap-3 flex-wrap">
        <input
          className="form-input"
          style={{ flex: 1, minWidth: '220px' }}
          placeholder="Search workspaces by title, party, role, or type…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select
          className="form-input"
          style={{ width: 'auto' }}
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
        >
          <option value="">All Contract Types</option>
          {Object.values(CONTRACT_TYPES).map(ct => (
            <option key={ct.id} value={ct.id}>
              {ct.shortLabel}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={e => setShowArchived(e.target.checked)}
          />
          Show Archived
        </label>
      </div>

      {/* Workspaces List */}
      {data.workspaces.length === 0 ? (
        <div className="card empty-state">
          <div className="icon">⚖️</div>
          <h3 className="mb-2">No Contract Workspaces Yet</h3>
          <p className="text-sm text-muted mb-4">
            Upload an employment agreement, NDA, freelance contract, lease, or tender document to start a guided risk and decision workspace.
          </p>
          <Link href="/workspaces/new" className="btn btn-primary">
            Analyze Your First Contract →
          </Link>
        </div>
      ) : (
        <div className="grid-2">
          {data.workspaces.map(ws => {
            const verdictKey = ws.latestReport?.overallVerdict as
              | OverallRecommendation
              | undefined;
            const recMeta = verdictKey ? RECOMMENDATION_LABELS[verdictKey] : null;
            return (
              <Link
                key={ws.id}
                href={`/workspaces/${ws.id}`}
                className="card"
                style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>{ws.title}</h3>
                    <div className="text-xs text-muted">
                      {ws.contractTypeLabel} · Role: {ws.userRole || 'Reviewer'}
                    </div>
                  </div>
                  <span className="badge badge-info">
                    {ws.lifecycleStage.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap mb-3">
                  {recMeta && (
                    <span className={`badge badge-${recMeta.tone}`}>
                      {recMeta.label}
                    </span>
                  )}
                  {ws.criticalCount > 0 && (
                    <span className="badge badge-critical">
                      {ws.criticalCount} Critical
                    </span>
                  )}
                  {ws.highCount > 0 && (
                    <span className="badge badge-high">{ws.highCount} High</span>
                  )}
                  {ws.latestReport && ws.latestReport.missingCount > 0 && (
                    <span className="badge badge-medium">
                      {ws.latestReport.missingCount} Missing Protections
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-muted">
                  <span>
                    {ws.versionCount} version(s) · {ws.openObligationCount} open obligation(s)
                  </span>
                  <span>Updated {new Date(ws.updatedAt).toLocaleDateString()}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Deadlines & Recent Revisions Panels */}
      <div className="grid-2">
        <div className="card">
          <h3 className="mb-2 text-sm" style={{ fontWeight: 700 }}>
            Upcoming Contractual & Tender Deadlines
          </h3>
          {data.upcomingDeadlines.length === 0 ? (
            <p className="text-xs text-muted">
              No dated obligations scheduled. Confirm extracted dates inside a workspace to track them here.
            </p>
          ) : (
            <div className="flex-col gap-2">
              {data.upcomingDeadlines.slice(0, 6).map(d => (
                <Link
                  key={d.id}
                  href={`/workspaces/${d.workspace.id}`}
                  className="flex items-center justify-between gap-2 text-xs"
                  style={{
                    textDecoration: 'none',
                    color: 'inherit',
                    padding: '0.55rem 0.7rem',
                    borderRadius: '0.45rem',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <strong>{d.title}</strong>
                    <div className="text-muted">{d.workspace.title}</div>
                  </div>
                  <span className="badge badge-medium">
                    {new Date(d.dueDate).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="mb-2 text-sm" style={{ fontWeight: 700 }}>
            Tender Submission Deadlines & Legacy Reports
          </h3>
          {data.tenderDeadlines.length > 0 && (
            <div className="flex-col gap-2 mb-3">
              {data.tenderDeadlines.slice(0, 3).map(td => (
                <Link
                  key={td.id}
                  href={`/workspaces/${td.workspace.id}`}
                  className="alert alert-warning text-xs"
                  style={{ textDecoration: 'none', display: 'block', padding: '0.5rem 0.7rem' }}
                >
                  <strong>{td.title}</strong> ({td.workspace.title}) — Due{' '}
                  {new Date(td.dueDate).toLocaleDateString()}
                </Link>
              ))}
            </div>
          )}

          {data.standaloneLegacyReports.length > 0 ? (
            <div className="flex-col gap-2">
              <div className="text-xs text-muted">
                Standalone / Legacy v1 Reports (upgradeable to full Workspaces):
              </div>
              {data.standaloneLegacyReports.slice(0, 4).map(r => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 text-xs"
                  style={{
                    padding: '0.5rem 0.7rem',
                    borderRadius: '0.45rem',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <Link href={`/reports/${r.id}`} style={{ color: 'var(--accent-h)' }}>
                    {r.contractName} (Score: {r.riskScore})
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={promotingId === r.id}
                    onClick={() => promoteLegacy(r.id)}
                  >
                    {promotingId === r.id ? 'Creating…' : 'Open as Workspace'}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">
              All reports are organized inside Contract Workspaces.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

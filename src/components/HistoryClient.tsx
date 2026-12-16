'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  RECOMMENDATION_LABELS,
  type OverallRecommendation,
} from '@/lib/types';

interface HistoryReportRow {
  id: string;
  contractName: string;
  riskScore: number;
  schemaVersion: number;
  isLegacy: boolean;
  reportType: string;
  contractType: string;
  userRole: string;
  overallVerdict: string;
  overallRiskTier: string;
  confidenceLevel: string;
  severityCounts: Record<string, number>;
  missingCount: number;
  riskCount: number;
  textRetained: boolean;
  isArchived: boolean;
  createdAt: string;
  workspace: {
    id: string;
    title: string;
    contractType: string;
    lifecycleStage: string;
  } | null;
  version: {
    id: string;
    versionNumber: number;
    versionLabel: string;
  } | null;
  receipt: {
    txId: string;
    amount: number;
    asset: string;
    network: string;
    createdAt: string;
  } | null;
}

export default function HistoryClient({
  initialReports,
}: {
  initialReports: HistoryReportRow[];
}) {
  const [reports, setReports] = useState<HistoryReportRow[]>(initialReports);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (typeFilter) params.set('type', typeFilter);
    if (showArchived) params.set('archived', 'true');
    const res = await fetch(`/api/history?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setReports(data.reports);
    }
  }, [search, typeFilter, showArchived]);

  useEffect(() => {
    const t = setTimeout(reload, 180);
    return () => clearTimeout(t);
  }, [reload]);

  const toggleArchive = async (r: HistoryReportRow) => {
    await fetch(`/api/reports/${r.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isArchived: !r.isArchived }),
    });
    await reload();
  };

  const deleteReport = async (id: string) => {
    if (!confirm('Delete this analysis report permanently?')) return;
    await fetch(`/api/reports/${id}`, { method: 'DELETE' });
    await reload();
  };

  return (
    <div className="flex-col gap-4">
      <div className="card card-sm flex items-center gap-3 flex-wrap">
        <input
          className="form-input"
          style={{ flex: 1, minWidth: '220px' }}
          placeholder="Search reports by contract name, workspace, or represented role…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select
          className="form-input"
          style={{ width: 'auto' }}
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
        >
          <option value="">All Report Modes</option>
          <option value="CONTRACT">Standard Contracts</option>
          <option value="TENDER">Tender Documents</option>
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

      {reports.length === 0 ? (
        <div className="card empty-state">
          <div className="icon">📋</div>
          <h3>No Matching Reports</h3>
          <p className="text-sm text-muted mb-4">
            Previously purchased contract and tender analyses appear here and can be reopened anytime without re-paying.
          </p>
          <Link href="/workspaces/new" className="btn btn-primary">
            Start New Assessment
          </Link>
        </div>
      ) : (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="history-table">
            <thead>
              <tr>
                <th>Contract & Version</th>
                <th>Perspective</th>
                <th>Decision Verdict</th>
                <th>Risk Breakdown</th>
                <th>Analyzed</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map(r => {
                const verdictMeta =
                  RECOMMENDATION_LABELS[r.overallVerdict as OverallRecommendation];
                const reopenHref = r.workspace
                  ? `/workspaces/${r.workspace.id}`
                  : `/reports/${r.id}`;
                return (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{r.contractName}</div>
                      <div className="text-xs text-muted">
                        {r.workspace ? `Workspace: ${r.workspace.title}` : 'Standalone Report'}
                        {r.version ? ` · ${r.version.versionLabel}` : ''}
                        {r.isLegacy && ' · Legacy v1'}
                      </div>
                      {!r.textRetained && (
                        <span className="badge badge-medium mt-1">Ephemeral (Text Purged)</span>
                      )}
                    </td>
                    <td>
                      <div className="text-xs">
                        <strong>{r.contractType}</strong>
                      </div>
                      <div className="text-xs text-muted">{r.userRole}</div>
                    </td>
                    <td>
                      {verdictMeta ? (
                        <span className={`badge badge-${verdictMeta.tone}`}>
                          {verdictMeta.label}
                        </span>
                      ) : (
                        <span className="badge">{r.overallRiskTier}</span>
                      )}
                      <div className="text-xs text-muted mt-1">
                        Index: {r.riskScore}/100 · Confidence: {r.confidenceLevel}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1 flex-wrap">
                        {(r.severityCounts?.critical || 0) > 0 && (
                          <span className="badge badge-critical">
                            {r.severityCounts.critical} Crit
                          </span>
                        )}
                        {(r.severityCounts?.high || 0) > 0 && (
                          <span className="badge badge-high">
                            {r.severityCounts.high} High
                          </span>
                        )}
                        <span className="badge">
                          {r.riskCount} clauses · {r.missingCount} gaps
                        </span>
                      </div>
                    </td>
                    <td className="text-xs text-muted">
                      {new Date(r.createdAt).toLocaleDateString()}
                      {r.receipt && (
                        <div className="mt-1">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}
                            onClick={() =>
                              setExpandedReceiptId(
                                expandedReceiptId === r.id ? null : r.id
                              )
                            }
                          >
                            Receipt ({(r.receipt.amount / 1_000_000).toFixed(2)} {r.receipt.asset})
                          </button>
                          {expandedReceiptId === r.id && (
                            <div className="mt-1 font-mono">
                              <a
                                href={`https://lora.algokit.io/${
                                  r.receipt.network === 'algorand-mainnet'
                                    ? 'mainnet'
                                    : 'testnet'
                                }/transaction/${r.receipt.txId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="txid-link"
                              >
                                {r.receipt.txId.slice(0, 10)}… ↗
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-1 flex-wrap">
                        <Link href={reopenHref} className="btn btn-primary btn-sm">
                          Reopen
                        </Link>
                        <Link href={`/reports/${r.id}`} className="btn btn-ghost btn-sm">
                          Report
                        </Link>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => toggleArchive(r)}
                        >
                          {r.isArchived ? 'Restore' : 'Archive'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => deleteReport(r.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

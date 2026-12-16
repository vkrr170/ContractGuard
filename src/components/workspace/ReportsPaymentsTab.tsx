'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  buildComprehensiveReportMarkdown,
  buildExecutiveSummaryMarkdown,
  buildNegotiationPackageMarkdown,
  buildTenderChecklistMarkdown,
  type ExportWorkspaceMeta,
} from '@/lib/exporters';
import type { NormalizedReportView } from '@/lib/legacy-adapter';
import type { NegotiationPackagePayload } from '@/lib/types';
import type { ChecklistItemRow } from './TenderTab';

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPaymentsTab({
  workspaceId,
  workspaceMeta,
  reports,
  selectedReportId,
  onSelectReport,
  negotiations,
  checklist,
  paymentSessions,
  retentionMode,
  onRefresh,
}: {
  workspaceId: string;
  workspaceMeta: ExportWorkspaceMeta;
  reports: NormalizedReportView[];
  selectedReportId: string;
  onSelectReport: (id: string) => void;
  negotiations: Array<{
    id: string;
    title: string;
    packageJson: string;
    editedMarkdown: string | null;
  }>;
  checklist: ChecklistItemRow[];
  paymentSessions: Array<{
    id: string;
    purpose: string;
    amount: number;
    asset: string;
    network: string;
    txId: string | null;
    status: string;
    errorMessage: string | null;
    paidAt: string | null;
    createdAt: string;
  }>;
  retentionMode: string;
  onRefresh: () => Promise<void> | void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const activeReport =
    reports.find(r => r.id === selectedReportId) || reports[0];
  const slug = workspaceMeta.title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();

  const handlePurgeRawText = async () => {
    if (
      !confirm(
        'Purge stored raw contract text across all versions and reports in this workspace? Structured risk reports will be kept.'
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await fetch(`/api/workspaces/${workspaceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PURGE_RAW_TEXT' }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (
      !confirm(
        'Permanently delete this contract workspace, all versions, reports, obligations, and chat history? This cannot be undone.'
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: 'DELETE',
      });
      if (res.ok) router.push('/dashboard');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-col gap-4">
      {/* Reports & Exports */}
      <div className="card">
        <h3 className="mb-1" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Analysis Reports & Exports
        </h3>
        <p className="text-xs text-muted mb-3">
          Reopen any previously purchased report without paying again, or download structured outputs.
        </p>

        {reports.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-4">
            <span className="text-xs text-muted">Report Version:</span>
            {reports.map((r, idx) => (
              <button
                key={r.id}
                type="button"
                className={`btn btn-sm ${
                  r.id === activeReport?.id ? 'btn-primary' : 'btn-ghost'
                }`}
                onClick={() => onSelectReport(r.id)}
              >
                Report #{reports.length - idx} · {new Date(r.createdAt).toLocaleDateString()}
              </button>
            ))}
          </div>
        )}

        {activeReport && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.print()}
            >
              🖨️ Print / Save PDF
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadMarkdown(
                  `${slug}-full-report.md`,
                  buildComprehensiveReportMarkdown(workspaceMeta, activeReport.payload)
                )
              }
            >
              Download Full Report (.md)
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadMarkdown(
                  `${slug}-executive-summary.md`,
                  buildExecutiveSummaryMarkdown(workspaceMeta, activeReport.payload)
                )
              }
            >
              Export Executive Summary (.md)
            </button>
            {negotiations[0] && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  const pkg = JSON.parse(
                    negotiations[0].packageJson
                  ) as NegotiationPackagePayload;
                  downloadMarkdown(
                    `${slug}-negotiation-requests.md`,
                    buildNegotiationPackageMarkdown(
                      workspaceMeta,
                      pkg,
                      negotiations[0].editedMarkdown
                    )
                  );
                }}
              >
                Export Negotiation Requests (.md)
              </button>
            )}
            {activeReport.payload.reportType === 'TENDER' && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  downloadMarkdown(
                    `${slug}-tender-checklist.md`,
                    buildTenderChecklistMarkdown(
                      workspaceMeta,
                      activeReport.payload,
                      checklist
                    )
                  )
                }
              >
                Export Tender Eligibility & Checklist (.md)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Privacy & Retention Controls */}
      <div className="card">
        <h3 className="mb-1" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Privacy & Document Retention Controls
        </h3>
        <p className="text-xs text-muted mb-3">
          Current workspace retention mode: <strong>{retentionMode}</strong>. Confidential contract text is never stored on the Algorand blockchain.
        </p>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={handlePurgeRawText}
          >
            Purge Stored Raw Document Text (Keep Findings)
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={handleDeleteWorkspace}
          >
            Delete Entire Workspace & Reports
          </button>
        </div>
      </div>

      {/* Payment Receipts & x402 Sessions */}
      <div className="card">
        <h3 className="mb-3" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
          Algorand x402 Payment Receipts & Sessions
        </h3>

        {reports.filter(r => r.receipt).length === 0 && paymentSessions.length === 0 ? (
          <p className="text-xs text-muted">No payment records linked to this workspace.</p>
        ) : (
          <table className="history-table">
            <thead>
              <tr>
                <th>Purpose / Report</th>
                <th>Amount</th>
                <th>Network</th>
                <th>Status</th>
                <th>TxID</th>
                <th>Explorer</th>
              </tr>
            </thead>
            <tbody>
              {reports
                .filter(r => r.receipt)
                .map(r => (
                  <tr key={r.id}>
                    <td>{r.contractName}</td>
                    <td>{(r.receipt!.amount / 1_000_000).toFixed(2)} {r.receipt!.asset}</td>
                    <td>
                      <span className="badge badge-testnet">
                        {r.receipt!.network === 'algorand-testnet' ? 'TestNet' : 'MainNet'}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-low">Completed</span>
                    </td>
                    <td className="font-mono text-xs">
                      {r.receipt!.txId.slice(0, 8)}…{r.receipt!.txId.slice(-6)}
                    </td>
                    <td>
                      <a
                        className="txid-link"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={`https://lora.algokit.io/${
                          r.receipt!.network === 'algorand-mainnet' ? 'mainnet' : 'testnet'
                        }/transaction/${r.receipt!.txId}`}
                      >
                        Verify ↗
                      </a>
                    </td>
                  </tr>
                ))}
              {paymentSessions
                .filter(ps => ps.status !== 'COMPLETED')
                .map(ps => (
                  <tr key={ps.id}>
                    <td>{ps.purpose.replace(/_/g, ' ')}</td>
                    <td>{(ps.amount / 1_000_000).toFixed(2)} {ps.asset}</td>
                    <td>
                      <span className="badge badge-testnet">
                        {ps.network === 'algorand-testnet' ? 'TestNet' : 'MainNet'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          ps.status === 'FAILED_RECOVERABLE' ? 'badge-high' : 'badge-info'
                        }`}
                      >
                        {ps.status}
                      </span>
                    </td>
                    <td className="font-mono text-xs">
                      {ps.txId ? `${ps.txId.slice(0, 8)}…` : 'Pending'}
                    </td>
                    <td className="text-xs text-muted">{ps.errorMessage || '—'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

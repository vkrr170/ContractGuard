'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { NormalizedReportView } from '@/lib/legacy-adapter';
import {
  buildComprehensiveReportMarkdown,
  buildExecutiveSummaryMarkdown,
} from '@/lib/exporters';
import OverviewTab from './workspace/OverviewTab';
import { MissingProtectionsTab, RisksTab } from './workspace/RisksAndMissingTabs';
import RecommendationsTab from './workspace/RecommendationsTab';

export default function ReportViewerClient({
  report,
}: {
  report: NormalizedReportView;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'overview' | 'risks' | 'missing' | 'actions'>('overview');
  const [promoting, setPromoting] = useState(false);

  const meta = {
    title: report.contractName,
    contractType: report.payload.context.contractType,
    lifecycleStage: 'UNDER_REVIEW',
    userPartyName: report.payload.context.userPartyName,
    userRole: report.payload.context.userRole,
    governingLaw: report.payload.context.governingLaw,
    jurisdiction: report.payload.context.jurisdiction,
  };

  const downloadMd = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const promoteToWorkspace = async () => {
    setPromoting(true);
    try {
      const res = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ legacyReportId: report.id }),
      });
      const data = await res.json();
      if (res.ok && data.workspaceId) {
        router.push(`/workspaces/${data.workspaceId}`);
      }
    } finally {
      setPromoting(false);
    }
  };

  return (
    <div className="flex-col gap-4">
      <div className="card">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>
                {report.contractName}
              </h1>
              {report.isLegacy && (
                <span className="badge badge-medium">Legacy v1 Report</span>
              )}
              {!report.textRetained && (
                <span className="badge badge-info">Ephemeral Text Purged</span>
              )}
            </div>
            <p className="text-xs text-muted">
              Analyzed {new Date(report.createdAt).toLocaleString()} · Perspective:{' '}
              {report.payload.context.userRole} · Purchased report reopened at zero cost
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap no-print">
            {report.workspaceId ? (
              <Link
                href={`/workspaces/${report.workspaceId}`}
                className="btn btn-primary btn-sm"
              >
                Open Full Workspace →
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={promoting}
                onClick={promoteToWorkspace}
              >
                {promoting ? 'Opening…' : 'Open as Full Workspace →'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => window.print()}
            >
              Print / PDF
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadMd(
                  `${report.contractName.replace(/[^a-z0-9-_]+/gi, '-')}-report.md`,
                  buildComprehensiveReportMarkdown(meta, report.payload)
                )
              }
            >
              Export Report (.md)
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadMd(
                  `${report.contractName.replace(/[^a-z0-9-_]+/gi, '-')}-summary.md`,
                  buildExecutiveSummaryMarkdown(meta, report.payload)
                )
              }
            >
              Export Summary (.md)
            </button>
          </div>
        </div>
      </div>

      <div className="tabs no-print">
        <button
          type="button"
          className={`tab-btn ${tab === 'overview' ? 'active' : ''}`}
          onClick={() => setTab('overview')}
        >
          Overview & Summary
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'risks' ? 'active' : ''}`}
          onClick={() => setTab('risks')}
        >
          Risk Findings ({report.payload.risks.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'missing' ? 'active' : ''}`}
          onClick={() => setTab('missing')}
        >
          Missing Protections ({report.payload.missingProtections.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'actions' ? 'active' : ''}`}
          onClick={() => setTab('actions')}
        >
          Recommendations
        </button>
      </div>

      {tab === 'overview' && <OverviewTab payload={report.payload} />}
      {tab === 'risks' && (
        <RisksTab
          risks={report.payload.risks}
          selectedRiskIds={[]}
          onToggleSelectRisk={() => {}}
          isTender
        />
      )}
      {tab === 'missing' && (
        <MissingProtectionsTab
          missingProtections={report.payload.missingProtections}
          selectedMissingIds={[]}
          onToggleSelectMissing={() => {}}
          isTender
        />
      )}
      {tab === 'actions' && (
        <RecommendationsTab actionPlan={report.payload.actionPlan} />
      )}

      {report.receipt && (
        <div className="card card-sm text-xs text-muted flex items-center justify-between flex-wrap gap-2">
          <span>
            Payment Receipt: {(report.receipt.amount / 1_000_000).toFixed(2)}{' '}
            {report.receipt.asset} ({report.receipt.network}) · TxID:{' '}
            <span className="font-mono">{report.receipt.txId}</span>
          </span>
          <a
            href={`https://lora.algokit.io/${
              report.receipt.network === 'algorand-mainnet' ? 'mainnet' : 'testnet'
            }/transaction/${report.receipt.txId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="txid-link"
          >
            View on Lora Explorer ↗
          </a>
        </div>
      )}
    </div>
  );
}

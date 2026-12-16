'use client';

import { useState, useCallback } from 'react';
import {
  CONTRACT_LIFECYCLE_STAGES,
  CONTRACT_TYPES,
  TENDER_LIFECYCLE_STAGES,
  type BusinessProfile,
  type ContractType,
} from '@/lib/types';
import type { NormalizedReportView } from '@/lib/legacy-adapter';
import OverviewTab from './OverviewTab';
import { MissingProtectionsTab, RisksTab } from './RisksAndMissingTabs';
import RecommendationsTab from './RecommendationsTab';
import NegotiationTab from './NegotiationTab';
import TenderTab, { type ChecklistItemRow } from './TenderTab';
import VersionsCompareTab, {
  type ComparisonRow,
  type VersionRow,
} from './VersionsCompareTab';
import AssistantTab, { type ChatMessageRow } from './AssistantTab';
import ObligationsTab, { type ObligationRow } from './ObligationsTab';
import ReportsPaymentsTab from './ReportsPaymentsTab';

export interface WorkspaceFullDTO {
  id: string;
  title: string;
  contractType: string;
  lifecycleStage: string;
  documentForm: string;
  userPartyName: string | null;
  userRole: string | null;
  governingLaw: string | null;
  jurisdiction: string | null;
  purpose: string | null;
  userConcerns: string | null;
  retentionMode: string;
  isArchived: boolean;
  tenderProfile: BusinessProfile | null;
  versions: VersionRow[];
  reports: NormalizedReportView[];
  comparisons: ComparisonRow[];
  negotiations: Array<{
    id: string;
    title: string;
    packageJson: string;
    editedMarkdown: string | null;
    createdAt: string;
  }>;
  obligations: ObligationRow[];
  tenderChecklist: ChecklistItemRow[];
  chatMessages: ChatMessageRow[];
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
}

type TabId =
  | 'overview'
  | 'risks'
  | 'missing'
  | 'recommendations'
  | 'negotiation'
  | 'tender'
  | 'versions'
  | 'assistant'
  | 'obligations'
  | 'reports';

export default function WorkspaceShell({
  initialWorkspace,
  initialAlgoAddress,
}: {
  initialWorkspace: WorkspaceFullDTO;
  initialAlgoAddress: string;
}) {
  const [ws, setWs] = useState<WorkspaceFullDTO>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedReportId, setSelectedReportId] = useState<string>(
    initialWorkspace.reports[0]?.id || ''
  );
  const [selectedRiskIds, setSelectedRiskIds] = useState<string[]>([]);
  const [selectedMissingIds, setSelectedMissingIds] = useState<string[]>([]);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialWorkspace.title);
  const [savingMeta, setSavingMeta] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    const res = await fetch(`/api/workspaces/${ws.id}`);
    if (res.ok) {
      const data = await res.json();
      setWs(data.workspace);
      if (!selectedReportId && data.workspace.reports?.[0]?.id) {
        setSelectedReportId(data.workspace.reports[0].id);
      }
    }
  }, [ws.id, selectedReportId]);

  const activeReport =
    ws.reports.find(r => r.id === selectedReportId) || ws.reports[0] || null;
  const isTender = ws.contractType === 'TENDER';
  const typeMeta =
    CONTRACT_TYPES[ws.contractType as ContractType] || CONTRACT_TYPES.GENERAL;
  const stages = isTender ? TENDER_LIFECYCLE_STAGES : CONTRACT_LIFECYCLE_STAGES;

  const updateWorkspaceField = async (patch: Record<string, unknown>) => {
    setSavingMeta(true);
    try {
      const res = await fetch(`/api/workspaces/${ws.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        await refreshWorkspace();
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const toggleRisk = (id: string) =>
    setSelectedRiskIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  const toggleMissing = (id: string) =>
    setSelectedMissingIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );

  // Context-aware tabs: show Tender tab for Tenders, Negotiation tab for negotiable contracts
  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'overview', label: 'Overview' },
    {
      id: 'risks',
      label: `Risk Analysis (${activeReport?.payload.risks.length || 0})`,
    },
    {
      id: 'missing',
      label: `Missing Protections (${activeReport?.payload.missingProtections.length || 0})`,
    },
    { id: 'recommendations', label: 'Recommendations' },
    ...(isTender
      ? [{ id: 'tender' as TabId, label: 'Tender Eligibility & Checklist' }]
      : [{ id: 'negotiation' as TabId, label: 'Negotiation Assistant' }]),
    {
      id: 'versions',
      label: `Document Versions (${ws.versions.length})`,
    },
    { id: 'assistant', label: 'AI Assistant' },
    {
      id: 'obligations',
      label: `Obligations & Deadlines (${ws.obligations.length})`,
    },
    { id: 'reports', label: 'Reports & Payments' },
  ];

  return (
    <div className="flex-col gap-4">
      {/* Workspace Header */}
      <div className="card">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div style={{ flex: 1, minWidth: '260px' }}>
            {editingTitle ? (
              <div className="flex items-center gap-2 mb-2">
                <input
                  className="form-input"
                  style={{ maxWidth: '420px' }}
                  value={titleDraft}
                  onChange={e => setTitleDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={savingMeta}
                  onClick={async () => {
                    await updateWorkspaceField({ title: titleDraft });
                    setEditingTitle(false);
                  }}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setTitleDraft(ws.title);
                    setEditingTitle(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{ws.title}</h1>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm no-print"
                  onClick={() => {
                    setTitleDraft(ws.title);
                    setEditingTitle(true);
                  }}
                >
                  Rename
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge badge-info">{typeMeta.label}</span>
              <span className="badge">
                Perspective: {ws.userPartyName || 'User'} ({ws.userRole || 'Reviewer'})
              </span>
              <span className="badge">
                Law / Jurisdiction: {ws.governingLaw || 'Not specified'}
                {ws.jurisdiction && ws.jurisdiction !== 'Not specified'
                  ? ` · ${ws.jurisdiction}`
                  : ''}
              </span>
              <span
                className={`badge ${
                  ws.retentionMode === 'EPHEMERAL' ? 'badge-medium' : 'badge-low'
                }`}
              >
                Retention: {ws.retentionMode}
              </span>
              {ws.isArchived && <span className="badge">Archived</span>}
            </div>
          </div>

          {/* Manual Lifecycle Stage Selector (never auto-assumes signed) */}
          <div className="flex items-center gap-2 flex-wrap no-print">
            <div>
              <label
                htmlFor="lifecycle-stage"
                className="text-xs text-muted"
                style={{ display: 'block', marginBottom: '0.2rem' }}
              >
                Lifecycle Stage (Manual)
              </label>
              <select
                id="lifecycle-stage"
                className="form-input"
                style={{ width: 'auto', padding: '0.4rem 0.75rem' }}
                value={ws.lifecycleStage}
                disabled={savingMeta}
                onChange={e =>
                  updateWorkspaceField({ lifecycleStage: e.target.value })
                }
              >
                {stages.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginTop: '1.15rem' }}
              disabled={savingMeta}
              onClick={() =>
                updateWorkspaceField({ isArchived: !ws.isArchived })
              }
            >
              {ws.isArchived ? 'Unarchive' : 'Archive'}
            </button>
          </div>
        </div>
      </div>

      {/* Progressive Tabs */}
      <div className="tabs no-print" role="tablist">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            className={`tab-btn ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {!activeReport && activeTab !== 'versions' && activeTab !== 'obligations' ? (
        <div className="card empty-state">
          <div className="icon">📄</div>
          <h3>No Analysis Report Yet</h3>
          <p className="text-sm text-muted">
            Upload a document version or check Reports & Payments for recoverable sessions.
          </p>
        </div>
      ) : (
        <>
          {activeTab === 'overview' && activeReport && (
            <OverviewTab payload={activeReport.payload} />
          )}
          {activeTab === 'risks' && activeReport && (
            <RisksTab
              risks={activeReport.payload.risks}
              selectedRiskIds={selectedRiskIds}
              onToggleSelectRisk={toggleRisk}
              onSendToNegotiation={() => setActiveTab('negotiation')}
              isTender={isTender}
            />
          )}
          {activeTab === 'missing' && activeReport && (
            <MissingProtectionsTab
              missingProtections={activeReport.payload.missingProtections}
              selectedMissingIds={selectedMissingIds}
              onToggleSelectMissing={toggleMissing}
              onSendToNegotiation={() => setActiveTab('negotiation')}
              isTender={isTender}
            />
          )}
          {activeTab === 'recommendations' && activeReport && (
            <RecommendationsTab actionPlan={activeReport.payload.actionPlan} />
          )}
          {activeTab === 'negotiation' && activeReport && !isTender && (
            <NegotiationTab
              workspaceId={ws.id}
              reportId={activeReport.id}
              risks={activeReport.payload.risks}
              missingProtections={activeReport.payload.missingProtections}
              selectedRiskIds={selectedRiskIds}
              selectedMissingIds={selectedMissingIds}
              onToggleRisk={toggleRisk}
              onToggleMissing={toggleMissing}
              savedPackages={ws.negotiations}
              onPackageCreated={refreshWorkspace}
            />
          )}
          {activeTab === 'tender' && activeReport && isTender && (
            <TenderTab
              workspaceId={ws.id}
              payload={activeReport.payload}
              initialProfile={ws.tenderProfile}
              checklist={ws.tenderChecklist}
              onUpdated={refreshWorkspace}
              onGoToVersions={() => setActiveTab('versions')}
            />
          )}
          {activeTab === 'versions' && (
            <VersionsCompareTab
              workspaceId={ws.id}
              isTender={isTender}
              versions={ws.versions}
              comparisons={ws.comparisons}
              initialAlgoAddress={initialAlgoAddress}
              onRefresh={refreshWorkspace}
            />
          )}
          {activeTab === 'assistant' && (
            <AssistantTab
              workspaceId={ws.id}
              isTender={isTender}
              versions={ws.versions}
              messages={ws.chatMessages}
              onUpdated={refreshWorkspace}
            />
          )}
          {activeTab === 'obligations' && (
            <ObligationsTab
              workspaceId={ws.id}
              workspaceTitle={ws.title}
              obligations={ws.obligations}
              onUpdated={refreshWorkspace}
            />
          )}
          {activeTab === 'reports' && (
            <ReportsPaymentsTab
              workspaceId={ws.id}
              workspaceMeta={{
                title: ws.title,
                contractType: ws.contractType,
                lifecycleStage: ws.lifecycleStage,
                userPartyName: ws.userPartyName,
                userRole: ws.userRole,
                governingLaw: ws.governingLaw,
                jurisdiction: ws.jurisdiction,
              }}
              reports={ws.reports}
              selectedReportId={activeReport?.id || ''}
              onSelectReport={setSelectedReportId}
              negotiations={ws.negotiations}
              checklist={ws.tenderChecklist}
              paymentSessions={ws.paymentSessions}
              retentionMode={ws.retentionMode}
              onRefresh={refreshWorkspace}
            />
          )}
        </>
      )}
    </div>
  );
}

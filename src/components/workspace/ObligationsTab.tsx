'use client';

import { useState } from 'react';
import { buildObligationsICS } from '@/lib/exporters';

export interface ObligationRow {
  id: string;
  title: string;
  description: string;
  category: string;
  responsibleParty: string;
  isUserObligation: boolean;
  clauseReference: string | null;
  dueType: string;
  dueDate: string | null;
  dueDateText: string | null;
  triggerEvent: string | null;
  recurrenceRule: string | null;
  consequences: string | null;
  status: string;
  reminderDaysBefore: number;
  reminderEnabled: boolean;
}

export default function ObligationsTab({
  workspaceId,
  workspaceTitle,
  obligations,
  onUpdated,
}: {
  workspaceId: string;
  workspaceTitle: string;
  obligations: ObligationRow[];
  onUpdated: () => Promise<void> | void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('PAYMENT');
  const [responsibleParty, setResponsibleParty] = useState('User');
  const [dueDate, setDueDate] = useState('');
  const [reminderDays, setReminderDays] = useState(7);
  const [saving, setSaving] = useState(false);
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState('');

  const updateObligation = async (
    obligationId: string,
    patch: Record<string, unknown>
  ) => {
    await fetch(`/api/workspaces/${workspaceId}/obligations`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ obligationId, ...patch }),
    });
    await onUpdated();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch(`/api/workspaces/${workspaceId}/obligations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          category,
          responsibleParty,
          dueDate: dueDate || null,
          reminderDaysBefore: reminderDays,
        }),
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      setShowAdd(false);
      await onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const downloadICS = () => {
    const ics = buildObligationsICS(workspaceTitle, obligations);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspaceTitle.replace(/[^a-z0-9-_]+/gi, '-')}-deadlines.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const datedCount = obligations.filter(
    o => o.dueDate && o.status !== 'DISMISSED' && o.status !== 'COMPLETED'
  ).length;

  return (
    <div className="flex-col gap-4">
      <div className="card card-sm flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
            Obligations & Deadline Tracker ({obligations.length})
          </h3>
          <p className="text-xs text-muted">
            Relative trigger events (e.g., &ldquo;within 15 days of invoice&rdquo;) never have fabricated calendar dates. Set an actual trigger date once the event occurs to enable reminders and calendar export.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={datedCount === 0}
            onClick={downloadICS}
          >
            📅 Export Calendar (.ics) ({datedCount})
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowAdd(v => !v)}
          >
            {showAdd ? 'Close Form' : '+ Add Custom Obligation'}
          </button>
        </div>
      </div>

      {showAdd && (
        <form className="card" onSubmit={handleAdd}>
          <div className="grid-3">
            <div className="form-group">
              <label className="form-label">Obligation Title *</label>
              <input
                className="form-input"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Submit Renewal Non-Consent Notice"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-input"
                value={category}
                onChange={e => setCategory(e.target.value)}
              >
                <option value="PAYMENT">Payment</option>
                <option value="INVOICE">Invoice Submission</option>
                <option value="EXPIRY">Contract Expiry</option>
                <option value="RENEWAL">Renewal Window</option>
                <option value="TERMINATION_NOTICE">Termination Notice</option>
                <option value="DELIVERABLE">Deliverable</option>
                <option value="SECURITY_DEPOSIT">Security Deposit Return</option>
                <option value="WARRANTY">Warranty Period</option>
                <option value="COMPLIANCE">Compliance</option>
                <option value="TENDER_SUBMISSION">Tender Submission</option>
                <option value="PERFORMANCE_GUARANTEE">Performance Guarantee</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Due Date (Optional)</label>
              <input
                type="date"
                className="form-input"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Responsible Party</label>
              <input
                className="form-input"
                value={responsibleParty}
                onChange={e => setResponsibleParty(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Reminder Lead Time (Days Before)</label>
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

          <div className="form-group">
            <label className="form-label">Description *</label>
            <textarea
              className="form-input"
              style={{ minHeight: '80px' }}
              required
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            {saving ? 'Saving…' : 'Save Obligation'}
          </button>
        </form>
      )}

      {obligations.length === 0 ? (
        <div className="card empty-state">
          <div className="icon">📆</div>
          <h3>No Obligations Tracked Yet</h3>
          <p className="text-sm text-muted">
            Add custom obligations above or run a new analysis to extract deadlines automatically.
          </p>
        </div>
      ) : (
        obligations.map(ob => (
          <div key={ob.id} className="clause-card">
            <div className="clause-header">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`badge ${
                    ob.status === 'COMPLETED'
                      ? 'badge-low'
                      : ob.status === 'CONFIRMED'
                        ? 'badge-info'
                        : ob.status === 'DISMISSED'
                          ? ''
                          : 'badge-medium'
                  }`}
                >
                  {ob.status}
                </span>
                <span className="badge">{ob.category.replace(/_/g, ' ')}</span>
                <span className="badge">{ob.dueType.replace(/_/g, ' ')}</span>
                {ob.isUserObligation && (
                  <span className="badge badge-high">Your Obligation</span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {ob.status === 'EXTRACTED' && (
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    onClick={() => updateObligation(ob.id, { status: 'CONFIRMED' })}
                  >
                    Confirm
                  </button>
                )}
                {ob.status !== 'COMPLETED' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => updateObligation(ob.id, { status: 'COMPLETED' })}
                  >
                    Mark Complete
                  </button>
                )}
                {ob.status !== 'DISMISSED' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => updateObligation(ob.id, { status: 'DISMISSED' })}
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>

            <h4 className="text-sm" style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
              {ob.title}
            </h4>
            <p className="text-sm text-2 mb-2">{ob.description}</p>

            <div className="text-xs text-muted flex flex-wrap gap-3 mb-2">
              <span>
                Responsible: <strong>{ob.responsibleParty}</strong>
              </span>
              <span>
                Clause: <strong>{ob.clauseReference || 'Not specified'}</strong>
              </span>
              <span>
                Timing:{' '}
                <strong>
                  {ob.dueDate
                    ? new Date(ob.dueDate).toLocaleDateString()
                    : ob.dueDateText || 'Relative / Unspecified'}
                </strong>
              </span>
              {ob.triggerEvent && (
                <span>
                  Trigger Event: <strong>{ob.triggerEvent}</strong>
                </span>
              )}
              {ob.recurrenceRule && (
                <span>
                  Recurrence: <strong>{ob.recurrenceRule}</strong>
                </span>
              )}
            </div>

            {ob.consequences && (
              <p className="text-xs text-muted mb-2">
                <strong>Non-compliance risk:</strong> {ob.consequences}
              </p>
            )}

            <div className="flex items-center gap-3 flex-wrap mt-2">
              {editingDateId === ob.id ? (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    className="form-input"
                    style={{ width: 'auto', padding: '0.35rem 0.6rem' }}
                    value={dateDraft}
                    onChange={e => setDateDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      await updateObligation(ob.id, {
                        dueDate: dateDraft || null,
                        status: 'CONFIRMED',
                      });
                      setEditingDateId(null);
                    }}
                  >
                    Save Date
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setEditingDateId(null)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setEditingDateId(ob.id);
                    setDateDraft(
                      ob.dueDate ? ob.dueDate.slice(0, 10) : ''
                    );
                  }}
                >
                  {ob.dueDate ? 'Change Due Date' : 'Set Concrete Due Date'}
                </button>
              )}

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={ob.reminderEnabled}
                  onChange={e =>
                    updateObligation(ob.id, { reminderEnabled: e.target.checked })
                  }
                />
                Remind
                <input
                  type="number"
                  min={0}
                  max={180}
                  className="form-input"
                  style={{ width: '64px', padding: '0.25rem 0.45rem' }}
                  value={ob.reminderDaysBefore}
                  onChange={e =>
                    updateObligation(ob.id, {
                      reminderDaysBefore: Number(e.target.value),
                    })
                  }
                />
                days before
              </label>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

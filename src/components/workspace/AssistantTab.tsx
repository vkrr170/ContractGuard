'use client';

import { useState } from 'react';
import type { AssistantAnswerPayload } from '@/lib/types';

export interface ChatMessageRow {
  id: string;
  versionId: string | null;
  role: string;
  content: string;
  citationsJson: string | null;
  createdAt: string;
}

export default function AssistantTab({
  workspaceId,
  isTender,
  versions,
  messages,
  onUpdated,
}: {
  workspaceId: string;
  isTender: boolean;
  versions: Array<{ id: string; versionLabel: string; textRetained: boolean }>;
  messages: ChatMessageRow[];
  onUpdated: () => Promise<void> | void;
}) {
  const [selectedVersionId, setSelectedVersionId] = useState(
    versions[versions.length - 1]?.id || ''
  );
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  const starterQuestions = isTender
    ? [
        'Am I eligible to participate in this tender?',
        'What are the disqualification conditions?',
        'What is the EMD / bid security and when can it be forfeited?',
        'What documents and certificates are mandatory to submit?',
      ]
    : [
        'Can I terminate this agreement early and what notice is required?',
        'What happens if payment is delayed?',
        'What is my maximum contractual liability?',
        'Who owns the intellectual property created under this agreement?',
        'Can I work with another company or competitor?',
        'What happens if I breach confidentiality?',
      ];

  const ask = async (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setAsking(true);
    setError('');
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          versionId: selectedVersionId,
          question: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assistant failed');
      setQuestion('');
      await onUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to ask assistant');
    } finally {
      setAsking(false);
    }
  };

  const clearChat = async () => {
    await fetch(`/api/workspaces/${workspaceId}/chat`, { method: 'DELETE' });
    await onUpdated();
  };

  return (
    <div className="flex-col gap-4">
      <div className="card">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Contract-Grounded AI Assistant
            </h3>
            <p className="text-xs text-muted">
              Answers are grounded in your selected contract version, distinguish document facts from general legal principles, and cite supporting clauses.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="form-input"
              style={{ width: 'auto' }}
              value={selectedVersionId}
              onChange={e => setSelectedVersionId(e.target.value)}
            >
              {versions.map(v => (
                <option key={v.id} value={v.id}>
                  {v.versionLabel} {!v.textRetained ? '(Text purged)' : ''}
                </option>
              ))}
            </select>
            {messages.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearChat}>
                Clear History
              </button>
            )}
          </div>
        </div>

        {/* Starter Question Chips */}
        <div className="flex items-center gap-2 flex-wrap mb-4">
          {starterQuestions.map(sq => (
            <button
              key={sq}
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={asking}
              onClick={() => ask(sq)}
            >
              {sq}
            </button>
          ))}
        </div>

        {/* Conversation Feed */}
        <div
          className="flex-col gap-3 mb-4"
          style={{
            maxHeight: '480px',
            overflowY: 'auto',
            padding: '0.5rem',
            background: 'rgba(0,0,0,0.2)',
            borderRadius: '0.75rem',
            border: '1px solid var(--border)',
          }}
        >
          {messages.length === 0 ? (
            <p className="text-xs text-muted" style={{ padding: '1.5rem', textAlign: 'center' }}>
              Ask any question about this contract above or below.
            </p>
          ) : (
            messages.map(m => {
              const parsed: AssistantAnswerPayload | null = m.citationsJson
                ? (() => {
                    try {
                      return JSON.parse(m.citationsJson) as AssistantAnswerPayload;
                    } catch {
                      return null;
                    }
                  })()
                : null;

              return (
                <div
                  key={m.id}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '0.65rem',
                    background:
                      m.role === 'user'
                        ? 'rgba(79, 70, 229, 0.16)'
                        : 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="text-xs text-muted mb-1" style={{ fontWeight: 700 }}>
                    {m.role === 'user' ? 'You' : 'ContractGuard Assistant'} ·{' '}
                    {new Date(m.createdAt).toLocaleTimeString()}
                  </div>
                  <div className="text-sm text-2" style={{ whiteSpace: 'pre-wrap' }}>
                    {m.content}
                  </div>

                  {parsed && (
                    <div className="flex-col gap-2 mt-3">
                      {parsed.citations.length > 0 && (
                        <div>
                          <div className="text-xs text-muted" style={{ fontWeight: 700 }}>
                            SUPPORTING CLAUSES
                          </div>
                          {parsed.citations.map((c, idx) => (
                            <div
                              key={idx}
                              className="text-xs font-mono mt-1"
                              style={{
                                padding: '0.45rem 0.65rem',
                                background: 'rgba(0,0,0,0.3)',
                                borderRadius: '0.4rem',
                                border: '1px solid var(--border)',
                              }}
                            >
                              <strong>{c.clauseReference}</strong>
                              {c.pageHint ? ` (Page ${c.pageHint})` : ''}: &ldquo;{c.quote}&rdquo;{' '}
                              <span
                                className={`badge ${c.verified ? 'badge-low' : 'badge-medium'}`}
                              >
                                {c.verified ? 'Verified' : 'Unverified'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {parsed.documentFacts.length > 0 && (
                        <div className="text-xs text-2">
                          <strong>Document Facts:</strong> {parsed.documentFacts.join(' · ')}
                        </div>
                      )}
                      {parsed.generalLegalContext.length > 0 && (
                        <div className="text-xs text-muted">
                          <strong>General Legal Context (Non-Document):</strong>{' '}
                          {parsed.generalLegalContext.join(' · ')}
                        </div>
                      )}
                      {parsed.unavailableInformation.length > 0 && (
                        <div className="text-xs" style={{ color: '#fde047' }}>
                          <strong>Not Specified in Contract:</strong>{' '}
                          {parsed.unavailableInformation.join(' · ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {error && <p className="form-error mb-2">{error}</p>}

        <form
          className="flex gap-2"
          onSubmit={e => {
            e.preventDefault();
            ask(question);
          }}
        >
          <input
            className="form-input"
            value={question}
            onChange={e => setQuestion(e.target.value)}
            placeholder="Ask a question grounded in this contract version…"
            disabled={asking}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={asking || !question.trim()}
          >
            {asking ? 'Thinking…' : 'Ask'}
          </button>
        </form>
      </div>
    </div>
  );
}

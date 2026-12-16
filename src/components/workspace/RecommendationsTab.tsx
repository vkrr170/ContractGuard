'use client';

import { RECOMMENDATION_LABELS, type ActionPlan } from '@/lib/types';

export default function RecommendationsTab({ actionPlan }: { actionPlan: ActionPlan }) {
  const rec =
    RECOMMENDATION_LABELS[actionPlan.overallRecommendation] ||
    RECOMMENDATION_LABELS.CLARIFICATION_RECOMMENDED;

  const buckets: Array<{
    title: string;
    tone: string;
    items: string[];
    emptyText: string;
  }> = [
    {
      title: '1. Critical Issues to Resolve',
      tone: 'badge-critical',
      items: actionPlan.criticalIssuesToResolve,
      emptyText: 'No critical blockers identified.',
    },
    {
      title: '2. Terms to Negotiate',
      tone: 'badge-high',
      items: actionPlan.termsToNegotiate,
      emptyText: 'No specific clauses flagged for negotiation.',
    },
    {
      title: '3. Information to Clarify',
      tone: 'badge-medium',
      items: actionPlan.informationToClarify,
      emptyText: 'No major ambiguities flagged.',
    },
    {
      title: '4. Obligations to Verify',
      tone: 'badge-info',
      items: actionPlan.obligationsToVerify,
      emptyText: 'Verify extracted timelines in the Obligations tab.',
    },
    {
      title: '5. Terms to Acknowledge',
      tone: 'badge-low',
      items: actionPlan.termsToAcknowledge,
      emptyText: 'No low-impact acknowledgements listed.',
    },
    {
      title: '6. Issues Requiring Professional Legal Review',
      tone: 'badge-critical',
      items: actionPlan.issuesRequiringLegalReview,
      emptyText: 'Consult a qualified lawyer whenever binding liability or regulatory risk is material.',
    },
  ];

  return (
    <div className="flex-col gap-4">
      <div className="card">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <span className={`badge badge-${rec.tone}`}>
            Decision Verdict: {rec.label}
          </span>
        </div>
        <p className="text-sm text-2">{actionPlan.decisionRationale}</p>
        <p className="text-xs text-muted mt-2">
          Note: ContractGuard never guarantees that any agreement is legally safe or enforceable without professional review.
        </p>
      </div>

      <div className="grid-2">
        {buckets.map(bucket => (
          <div key={bucket.title} className="card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm" style={{ fontWeight: 700 }}>
                {bucket.title}
              </h3>
              <span className={`badge ${bucket.tone}`}>{bucket.items.length}</span>
            </div>
            {bucket.items.length === 0 ? (
              <p className="text-xs text-muted">{bucket.emptyText}</p>
            ) : (
              <ul style={{ paddingLeft: '1.1rem' }} className="text-sm text-2">
                {bucket.items.map((item, idx) => (
                  <li key={idx} style={{ marginBottom: '0.45rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

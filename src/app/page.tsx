import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function HomePage() {
  const session = await auth();
  if (session?.user) redirect('/dashboard');

  return (
    <div className="page" style={{ position: 'relative', overflow: 'hidden' }}>
      <nav className="navbar">
        <Link href="/" className="navbar-brand">⚖️ ContractGuard</Link>
        <div className="navbar-nav">
          <Link href="/auth/signin" className="btn btn-ghost btn-sm">Sign In</Link>
          <Link href="/auth/signup" className="btn btn-primary btn-sm">Get Started</Link>
        </div>
      </nav>

      <main
        className="container"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '4.5rem 1.5rem',
          textAlign: 'center',
        }}
      >
        <div
          className="badge badge-info mb-4"
          style={{ padding: '0.45rem 1rem', fontSize: '0.78rem' }}
        >
          AI Contract Decision Support · Algorand x402 · Gemini 4
        </div>

        <h1
          style={{
            fontSize: 'clamp(2.4rem, 6vw, 4.4rem)',
            fontWeight: 900,
            lineHeight: 1.1,
            marginBottom: '1.25rem',
            maxWidth: '900px',
            letterSpacing: '-0.025em',
          }}
        >
          Understand, Assess &amp; Negotiate{' '}
          <span className="gradient-text">Every Contract With Clarity</span>
        </h1>

        <p
          style={{
            fontSize: '1.12rem',
            color: 'var(--text-2)',
            maxWidth: '700px',
            marginBottom: '2.25rem',
            lineHeight: 1.7,
          }}
        >
          Go beyond basic clause tagging. ContractGuard evaluates agreements from your exact party perspective, surfaces missing protections, benchmarks tender eligibility, drafts negotiation redlines, compares revised versions, and tracks contractual deadlines — with pay-per-analysis via Algorand x402 and no mandatory subscriptions.
        </p>

        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link href="/auth/signup" className="btn btn-primary btn-lg">
            Start Free Preview &rarr;
          </Link>
          <Link href="/auth/signin" className="btn btn-ghost btn-lg">
            Sign In
          </Link>
        </div>

        <div
          className="grid-3 mt-6"
          style={{ width: '100%', textAlign: 'left', marginTop: '4rem' }}
        >
          {[
            {
              icon: '🧭',
              title: 'Role & Jurisdiction Aware',
              desc: 'Evaluates clauses from your side of the table (Employee, Tenant, Freelancer, Vendor, Bidder) across 10 contract types.',
            },
            {
              icon: '🛡️',
              title: 'Missing Protections & Evidence',
              desc: 'Flags absent safeguards separately from risky clauses, verifies verbatim quotes against source pages, and explains every risk.',
            },
            {
              icon: '🤝',
              title: 'Negotiation & Version Diff',
              desc: 'Draft editable replacement clauses and negotiation emails, then upload revised drafts to verify if amendments were actually incorporated.',
            },
            {
              icon: '🏛️',
              title: 'Dedicated Tender Mode',
              desc: 'Extract turnover, experience, EMD, and disqualification traps, match your Business Profile, and track mandatory submission checklists.',
            },
            {
              icon: '📆',
              title: 'Obligations & Calendar Export',
              desc: 'Track payment due dates, notice windows, and renewal deadlines with configurable reminders and .ics calendar export.',
            },
            {
              icon: '⛓️',
              title: 'Algorand x402 & Privacy First',
              desc: 'Explore freely before connecting a wallet. Zero contract data is placed on-chain, with browser PII redaction and ephemeral mode.',
            },
          ].map(f => (
            <div key={f.title} className="card">
              <div style={{ fontSize: '2rem', marginBottom: '0.65rem' }}>{f.icon}</div>
              <h3 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.35rem' }}>
                {f.title}
              </h3>
              <p className="text-sm text-2">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>

      <footer
        style={{
          borderTop: '1px solid var(--border)',
          padding: '1.5rem',
          textAlign: 'center',
          color: 'var(--text-3)',
          fontSize: '0.82rem',
        }}
      >
        ContractGuard — Informational Contract Decision Support &middot; Built on Algorand x402 &amp; Google Gemini
      </footer>
    </div>
  );
}

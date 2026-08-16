import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { signOut } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as any).id;
  const reports = await prisma.contractReport.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { receipt: true },
  });

  function riskColor(score: number) {
    if (score >= 70) return 'var(--high)';
    if (score >= 40) return 'var(--medium)';
    return 'var(--low)';
  }

  return (
    <div className="page">
      <nav className="navbar">
        <Link href="/dashboard" className="navbar-brand">⚖️ ContractGuard</Link>
        <div className="navbar-nav">
          <Link href="/dashboard" className="btn btn-ghost btn-sm">+ New Analysis</Link>
          <form action={async () => { 'use server'; await signOut({ redirectTo: '/' }); }}>
            <button type="submit" className="btn btn-ghost btn-sm">Sign Out</button>
          </form>
        </div>
      </nav>

      <main className="container section">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.375rem' }}>Analysis History</h1>
            <p style={{ color: 'var(--text-3)' }}>{reports.length} contract{reports.length !== 1 ? 's' : ''} analyzed</p>
          </div>
          <Link href="/dashboard" className="btn btn-primary">+ New Analysis</Link>
        </div>

        {reports.length === 0 ? (
          <div className="empty-state card">
            <div className="icon">📋</div>
            <h3>No Analyses Yet</h3>
            <p>Your contract analyses and payment receipts will appear here.</p>
            <Link href="/dashboard" className="btn btn-primary mt-4">Analyze Your First Contract</Link>
          </div>
        ) : (
          <div className="card" style={{ overflowX: 'auto' }}>
            <table className="history-table">
              <thead>
                <tr>
                  <th>Contract</th>
                  <th>Risk Score</th>
                  <th>Analyzed</th>
                  <th>Payment (ALGO)</th>
                  <th>TxID</th>
                  <th>Explorer</th>
                </tr>
              </thead>
              <tbody>
                {reports.map(r => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.contractName}</div>
                      <div style={{ color: 'var(--text-3)', fontSize: '0.75rem' }}>
                        {JSON.parse(r.analysisJson).length} risk clauses found
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 700, color: riskColor(r.riskScore) }}>
                        {r.riskScore}/100
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-2)', fontSize: '0.85rem' }}>
                      {new Date(r.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                      <br />
                      <span style={{ color: 'var(--text-3)', fontSize: '0.75rem' }}>
                        {new Date(r.createdAt).toLocaleTimeString()}
                      </span>
                    </td>
                    <td>
                      {r.receipt ? (
                        <span style={{ color: 'var(--low)', fontWeight: 600 }}>
                          {(r.receipt.amount / 1_000_000).toFixed(2)} {r.receipt.asset}
                        </span>
                      ) : '—'}
                    </td>
                    <td>
                      {r.receipt ? (
                        <span className="font-mono text-xs text-muted">
                          {r.receipt.txId.slice(0, 8)}…{r.receipt.txId.slice(-6)}
                        </span>
                      ) : '—'}
                    </td>
                    <td>
                      {r.receipt && (
                        <a
                          href={`https://lora.algokit.io/testnet/transaction/${r.receipt.txId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="txid-link"
                        >
                          View ↗
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

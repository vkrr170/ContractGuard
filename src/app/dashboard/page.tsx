import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { signOut } from '@/lib/auth';
import ContractAnalyzer from '@/components/ContractAnalyzer';
import { prisma } from '@/lib/prisma';

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  const userId = (session.user as any).id;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { algoAddress: true, name: true } });

  return (
    <div className="page">
      <nav className="navbar">
        <Link href="/dashboard" className="navbar-brand">⚖️ ContractGuard</Link>
        <div className="navbar-nav">
          <Link href="/history" className="btn btn-ghost btn-sm">📋 History</Link>
          <span style={{ color: 'var(--text-3)', fontSize: '0.875rem' }}>{session.user.name || session.user.email}</span>
          <form action={async () => { 'use server'; await signOut({ redirectTo: '/' }); }}>
            <button type="submit" className="btn btn-ghost btn-sm">Sign Out</button>
          </form>
        </div>
      </nav>

      <main className="container section">
        <div className="mb-6">
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '0.375rem' }}>Analyze Contract</h1>
          <p style={{ color: 'var(--text-3)' }}>Upload or paste a contract to identify risky clauses. Payment via Algorand X402.</p>
        </div>

        <ContractAnalyzer
          initialAlgoAddress={user?.algoAddress || ''}
          userId={userId}
        />
      </main>
    </div>
  );
}

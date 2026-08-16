import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function HomePage() {
  const session = await auth();
  if (session?.user) redirect('/dashboard');

  return (
    <div className="page" style={{ position: 'relative', overflow: 'hidden' }}>
      {/* Navbar */}
      <nav className="navbar animate-in">
        <Link href="/" className="navbar-brand">⚖️ ContractGuard</Link>
        <div className="navbar-nav">
          <Link href="/auth/signin" className="btn btn-ghost btn-sm">Sign In</Link>
          <Link href="/auth/signup" className="btn btn-primary btn-sm">Get Started</Link>
        </div>
      </nav>

      {/* Hero */}
      <main className="container" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '6rem 1.5rem', textAlign: 'center', zIndex: 10, position: 'relative' }}>
        <div className="animate-in" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(14,165,233,.1)', border: '1px solid rgba(14,165,233,.3)', borderRadius: '9999px', padding: '0.375rem 1.25rem', marginBottom: '2.5rem', fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 700, backdropFilter: 'blur(10px)' }}>
          <span className="wallet-dot" style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'currentColor', marginRight: '4px' }}></span>
          Powered by Algorand X402 &middot; Gemini AI
        </div>
        
        <h1 className="animate-in" style={{ fontSize: 'clamp(3rem, 7vw, 5rem)', fontWeight: 900, lineHeight: 1.1, marginBottom: '1.5rem', maxWidth: '850px', letterSpacing: '-0.02em' }}>
          Find Risky Clauses in<br />
          <span className="gradient-text">Legal Contracts Instantly</span>
        </h1>
        
        <p className="animate-in" style={{ fontSize: '1.25rem', color: 'var(--text-2)', maxWidth: '650px', marginBottom: '3rem', lineHeight: 1.7, fontWeight: 500 }}>
          Upload or paste any contract. Our AI identifies risky clauses, explains the exposure, and suggests safer alternatives — protected by Algorand blockchain micropayments.
        </p>
        
        <div className="animate-in" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link href="/auth/signup" className="btn btn-primary btn-lg" style={{ fontSize: '1.1rem', padding: '1rem 2.5rem' }}>Start Analyzing Free &rarr;</Link>
          <Link href="/auth/signin" className="btn btn-ghost btn-lg" style={{ fontSize: '1.1rem', padding: '1rem 2.5rem' }}>Sign In</Link>
        </div>

        {/* Features */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', marginTop: '6rem', maxWidth: '900px', width: '100%' }}>
          {[
            { icon: '🔍', title: 'Clause Detection', desc: '11 risk categories including indemnity, IP, jurisdiction, and more.' },
            { icon: '⛓️', title: 'Algorand X402', desc: 'Pay-per-analysis with real ALGO on TestNet. On-chain verification.' },
            { icon: '📋', title: 'Safer Redlines', desc: 'Get exact replacement clause text you can copy directly into your contract.' },
            { icon: '📁', title: 'PDF & DOCX', desc: 'Upload documents directly. No copy-pasting required.' },
          ].map((f, i) => (
            <div key={f.title} className="card animate-in" style={{ textAlign: 'left', animationDelay: `${0.4 + i * 0.1}s` }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '1rem', filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.2))' }}>{f.icon}</div>
              <h3 style={{ fontWeight: 800, marginBottom: '0.5rem', fontSize: '1.1rem', color: 'var(--text)' }}>{f.title}</h3>
              <p style={{ color: 'var(--text-2)', fontSize: '0.9rem', lineHeight: 1.6 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="animate-in" style={{ borderTop: '1px solid rgba(255,255,255,0.05)', padding: '2rem 1.5rem', textAlign: 'center', color: 'var(--text-3)', fontSize: '0.85rem', position: 'relative', zIndex: 10, backdropFilter: 'blur(10px)', animationDelay: '0.8s' }}>
        ContractGuard &mdash; Built on Algorand TestNet &middot; AI by Gemini
      </footer>
    </div>
  );
}

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  connectPeraWallet,
  disconnectPeraWallet,
  reconnectPeraSession,
} from '@/lib/wallet-client';

interface ReminderItem {
  id: string;
  title: string;
  dueDate: string;
  workspace: { id: string; title: string };
}

interface AppNavbarProps {
  userName?: string | null;
  initialAlgoAddress?: string | null;
}

export default function AppNavbar({
  userName,
  initialAlgoAddress,
}: AppNavbarProps) {
  const pathname = usePathname();
  const [algoAddress, setAlgoAddress] = useState(initialAlgoAddress || '');
  const [connecting, setConnecting] = useState(false);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [showReminders, setShowReminders] = useState(false);

  useEffect(() => {
    if (initialAlgoAddress) {
      reconnectPeraSession();
    }
    fetch('/api/workspaces')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.activeReminders) {
          setReminders(data.activeReminders);
        }
      })
      .catch(() => {});
  }, [initialAlgoAddress]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const addr = await connectPeraWallet();
      setAlgoAddress(addr);
    } catch {
      // User closed modal
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnectPeraWallet();
    setAlgoAddress('');
  };

  return (
    <nav className="navbar no-print">
      <div className="flex items-center gap-4 flex-wrap">
        <Link href="/dashboard" className="navbar-brand">
          ⚖️ ContractGuard
        </Link>
        <div className="flex items-center gap-1 flex-wrap">
          <Link
            href="/dashboard"
            className={`nav-link ${pathname === '/dashboard' ? 'active' : ''}`}
          >
            Dashboard
          </Link>
          <Link
            href="/workspaces/new"
            className={`nav-link ${pathname === '/workspaces/new' ? 'active' : ''}`}
          >
            + Analyze Contract
          </Link>
          <Link
            href="/history"
            className={`nav-link ${pathname === '/history' ? 'active' : ''}`}
          >
            Reports & History
          </Link>
          <Link
            href="/privacy"
            className={`nav-link ${pathname === '/privacy' ? 'active' : ''}`}
          >
            Privacy & Profile
          </Link>
        </div>
      </div>

      <div className="navbar-nav" style={{ position: 'relative' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Upcoming obligation reminders"
          onClick={() => setShowReminders(v => !v)}
        >
          🔔 {reminders.length > 0 ? `(${reminders.length})` : ''}
        </button>

        {showReminders && (
          <div
            className="card card-sm"
            style={{
              position: 'absolute',
              top: '2.75rem',
              right: 0,
              width: '320px',
              zIndex: 150,
              background: '#0b1120',
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <strong className="text-sm">Upcoming Deadlines</strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowReminders(false)}
              >
                ✕
              </button>
            </div>
            {reminders.length === 0 ? (
              <p className="text-xs text-muted">No confirmed deadlines within their reminder window.</p>
            ) : (
              <div className="flex-col gap-2">
                {reminders.slice(0, 5).map(rem => (
                  <Link
                    key={rem.id}
                    href={`/workspaces/${rem.workspace.id}`}
                    onClick={() => setShowReminders(false)}
                    className="alert alert-warning"
                    style={{ textDecoration: 'none', padding: '0.55rem 0.7rem', display: 'block' }}
                  >
                    <div className="text-xs" style={{ fontWeight: 700 }}>{rem.title}</div>
                    <div className="text-xs text-muted">
                      {rem.workspace.title} · Due {new Date(rem.dueDate).toLocaleDateString()}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {algoAddress ? (
          <div className="flex items-center gap-2">
            <span className="wallet-badge" title={algoAddress}>
              <span className="wallet-dot" />
              TestNet · {algoAddress.slice(0, 6)}…{algoAddress.slice(-4)}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleDisconnect}>
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleConnect}
            disabled={connecting}
          >
            {connecting ? 'Connecting…' : 'Connect Wallet (Optional)'}
          </button>
        )}

        {userName && (
          <span className="text-xs text-muted">{userName}</span>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => signOut({ callbackUrl: '/' })}
        >
          Sign Out
        </button>
      </div>
    </nav>
  );
}

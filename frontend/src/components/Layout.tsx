import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Bank,
  BookOpenText,
  ChartBar,
  CheckSquareOffset,
  Crosshair,
  Gauge,
  GitDiff,
  List,
  MagnifyingGlass,
  Moon,
  ShieldCheck,
  ShieldWarning,
  SignIn,
  SignOut,
  Sun,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { Badge } from './UiPrimitives';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: <Gauge size={18} weight="regular" />, end: true },
  { to: '/banking', label: 'Banking Simulation', icon: <Bank size={18} weight="regular" /> },
  { to: '/attack-lab', label: 'Attack Lab', icon: <Crosshair size={18} weight="regular" /> },
  { to: '/protection-lab', label: 'Protection Lab', icon: <ShieldCheck size={18} weight="regular" /> },
  { to: '/inspector', label: 'Request Inspector', icon: <MagnifyingGlass size={18} weight="regular" /> },
  { to: '/monitoring', label: 'Security Monitoring', icon: <ChartBar size={18} weight="regular" /> },
  { to: '/comparison', label: 'Security Comparison', icon: <GitDiff size={18} weight="regular" /> },
  { to: '/research', label: 'Research Center', icon: <BookOpenText size={18} weight="regular" /> },
  { to: '/tests', label: 'Tests & Settings', icon: <CheckSquareOffset size={18} weight="regular" /> },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, cookiePolicy, vulnerableActive, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
  );
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (next === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('csrf-lab-theme', next);
    } catch {
      // ignore storage errors
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/banking');
    } finally {
      setLoggingOut(false);
    }
  };

  const sameSiteLabel = cookiePolicy?.configuredSameSite ?? 'Lax';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {vulnerableActive && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-center gap-2 border-b border-[var(--sem-danger-border)] bg-[var(--sem-danger-bg)] px-4 py-1.5 text-xs font-medium text-[var(--sem-danger-fg)]"
        >
          <ShieldWarning size={16} weight="regular" className="shrink-0" />
          <span className="font-mono-tabular font-semibold">
            VULNERABLE LAB ACTIVE (LOCALHOST ONLY)
          </span>
          <span className="text-[var(--text-muted)]">
            Chain 1 endpoints are intentionally exposed on loopback 127.0.0.1 for isolated CSRF research.
          </span>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={sidebarOpen}
            className="soc-btn soc-btn-secondary lg:hidden px-2 py-1.5"
          >
            {sidebarOpen ? <X size={18} weight="regular" /> : <List size={18} weight="regular" />}
          </button>

          <NavLink
            to="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-[var(--text-primary)] no-underline"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]">
              <ShieldCheck size={18} weight="regular" />
            </span>
            <span className="truncate">CSRF Security Lab</span>
          </NavLink>

          <div className="hidden md:flex items-center gap-2 border-l border-[var(--border-subtle)] pl-3">
            <Badge tone="muted" mono>
              ORIGIN localhost:5173
            </Badge>
            <Badge
              tone={
                sameSiteLabel.toLowerCase() === 'none'
                  ? 'danger'
                  : sameSiteLabel.toLowerCase() === 'strict'
                    ? 'allowed'
                    : 'warn'
              }
              mono
            >
              SameSite={sameSiteLabel}
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="soc-btn soc-btn-secondary px-2.5 py-1.5 text-xs"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? (
              <>
                <Sun size={16} weight="regular" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon size={16} weight="regular" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs">
                <UserCircle size={16} weight="regular" className="text-[var(--text-muted)]" />
                <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                  {user.username}
                </span>
                <Badge tone={user.role === 'ADMIN' ? 'accent' : 'muted'} mono>
                  {user.role}
                </Badge>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="soc-btn soc-btn-secondary px-2.5 py-1.5 text-xs"
              >
                <SignOut size={16} weight="regular" />
                <span>{loggingOut ? 'Signing out' : 'Sign out'}</span>
              </button>
            </div>
          ) : (
            <NavLink to="/banking" className="soc-btn soc-btn-primary px-3 py-1.5 text-xs no-underline">
              <SignIn size={16} weight="regular" />
              <span>Sign in</span>
            </NavLink>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 relative">
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-20 bg-black/55 lg:hidden"
            aria-hidden="true"
          />
        )}

        <aside
          aria-label="Primary workbench navigation"
          className={`fixed lg:static inset-y-0 left-0 z-20 flex w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-transform duration-150 lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0 pt-14 lg:pt-0' : '-translate-x-full'
          }`}
        >
          <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="Lab modules">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium no-underline transition-colors ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border border-transparent'
                  }`
                }
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-[var(--border-subtle)] p-3 text-xs text-[var(--text-muted)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span>Attacker Origin</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">127.0.0.1:5174</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Backend Proxy</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">127.0.0.1:8080</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Session Cookie</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {cookiePolicy?.sessionActive ? 'Active' : 'None'}
              </span>
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1380px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

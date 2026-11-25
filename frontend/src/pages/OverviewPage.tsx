import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bank,
  Crosshair,
  MagnifyingGlass,
  Pulse,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/useAuth';
import type { MonitoringSummaryDto, SimulationDto } from '../types/api';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SkeletonCards,
} from '../components/UiPrimitives';

interface ChainTopologyItem {
  order: string;
  beanName: string;
  matcher: string;
  classification: string;
  tone: 'danger' | 'allowed' | 'warn' | 'accent';
  controls: string;
  routeTo: string;
  routeLabel: string;
}

const CHAIN_TOPOLOGY: ChainTopologyItem[] = [
  {
    order: '@Order(1)',
    beanName: 'vulnerableLabFilterChain',
    matcher: '/api/lab/vulnerable/**',
    classification: 'VULNERABLE_LAB',
    tone: 'danger',
    controls: 'Session cookie auth only; CSRF disabled; loopback 127.0.0.1 guard; lab profile + flag gated.',
    routeTo: '/attack-lab',
    routeLabel: 'Open Attack Lab',
  },
  {
    order: '@Order(2)',
    beanName: 'synchronizerLabFilterChain',
    matcher: '/api/lab/protected/synchronizer/**',
    classification: 'PRODUCTION_RECOMMENDED',
    tone: 'allowed',
    controls: 'Isolated Spring Security native HttpSessionCsrfTokenRepository with XOR BREACH masking.',
    routeTo: '/protection-lab',
    routeLabel: 'Test Synchronizer',
  },
  {
    order: '@Order(3)',
    beanName: 'customLabFilterChain',
    matcher: '/api/lab/protected/**',
    classification: 'ISOLATED_DEFENSES',
    tone: 'warn',
    controls: 'LabProtectionFilter dispatching Naive/Signed Double Submit, Origin, Referer, Fetch Metadata; fail-closed.',
    routeTo: '/protection-lab',
    routeLabel: 'Open Protection Lab',
  },
  {
    order: '@Order(4)',
    beanName: 'coreAppFilterChain',
    matcher: '/** (Banking, Telemetry, Admin)',
    classification: 'PRODUCTION_LAYERED',
    tone: 'accent',
    controls: 'Synchronizer CSRF + ProductionDefenseFilter (Origin/Sec-Fetch-Site/JSON) + Ownership + Role RBAC.',
    routeTo: '/banking',
    routeLabel: 'Open Banking',
  },
];

export function OverviewPage() {
  const { user, cookiePolicy, vulnerableActive } = useAuth();
  const [summary, setSummary] = useState<MonitoringSummaryDto | null>(null);
  const [simulations, setSimulations] = useState<SimulationDto[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(user));
  const [error, setError] = useState<{ status?: number; reasonCode?: string; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        if (!cancelled) {
          setSummary(null);
          setSimulations([]);
          setLoading(false);
        }
        return;
      }
      try {
        const [sum, sims] = await Promise.all([
          apiRequest<MonitoringSummaryDto>('/api/monitoring/summary'),
          apiRequest<SimulationDto[]>('/api/simulations'),
        ]);
        if (!cancelled) {
          setSummary(sum);
          setSimulations(sims);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          const e = err as { status?: number; reasonCode?: string; message?: string };
          setError({
            status: e.status,
            reasonCode: e.reasonCode,
            message: e.message ?? 'Could not load live telemetry summary.',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const exploitedCount = simulations.filter((s) => s.verdict === 'EXPLOITED').length;
  const blockedCount = simulations.filter((s) => s.verdict === 'BLOCKED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Operations Overview"
        description="Active CSRF defense posture, 4-chain Spring Security topology, and live database-backed telemetry."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              <Bank size={16} weight="regular" />
              <span>Banking Simulation</span>
            </Link>
            <Link to="/attack-lab" className="soc-btn soc-btn-secondary no-underline">
              <Crosshair size={16} weight="regular" />
              <span>Attack Lab</span>
            </Link>
          </div>
        }
      />

      {/* Active Security Posture Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Active security posture">
        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Session Identity</span>
            <ShieldCheck size={16} weight="regular" />
          </div>
          <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
            {user ? user.username : 'Unauthenticated'}
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>Role:</span>
            <Badge tone={user?.role === 'ADMIN' ? 'accent' : 'muted'} mono>
              {user ? user.role : 'GUEST'}
            </Badge>
          </div>
        </div>

        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Session Cookie Policy</span>
            <SlidersHorizontal size={16} weight="regular" />
          </div>
          <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
            SameSite={cookiePolicy?.configuredSameSite ?? 'Lax'}
          </div>
          <div className="font-mono-tabular text-xs text-[var(--text-muted)] flex flex-wrap gap-3">
            <span>HttpOnly={String(cookiePolicy?.httpOnly ?? true)}</span>
            <span>Secure={String(cookiePolicy?.secureFlagActive ?? false)}</span>
          </div>
        </div>

        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Vulnerable Chain 1</span>
            <ShieldWarning size={16} weight="regular" />
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={vulnerableActive ? 'danger' : 'allowed'} mono>
              {vulnerableActive ? 'ACTIVE (LOOPBACK)' : 'DISABLED'}
            </Badge>
          </div>
          <div className="font-mono-tabular text-xs text-[var(--text-muted)]">
            Attacker origin: 127.0.0.1:5174
          </div>
        </div>

        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Trusted Browser Origin</span>
            <Pulse size={16} weight="regular" />
          </div>
          <div className="font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
            http://localhost:5173
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Proxy preserves Origin &amp; Sec-Fetch-*
          </div>
        </div>
      </section>

      {/* 4-Chain Spring Security Topology */}
      <section className="soc-panel overflow-hidden" aria-labelledby="topology-heading">
        <div className="flex flex-col gap-1 border-b border-[var(--border-subtle)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="topology-heading" className="text-base font-semibold text-[var(--text-primary)]">
              Consolidated 4-Chain SecurityFilterChain Topology
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Every banking, lab, and auth request traverses RequestRecordingFilter before entering exactly one disjoint chain.
            </p>
          </div>
          <Badge tone="muted" mono>
            ZERO-SECRET TELEMETRY
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="soc-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Security Chain</th>
                <th>Path Matcher</th>
                <th>Profile / Mode</th>
                <th>Enforced Controls</th>
                <th>Workspace</th>
              </tr>
            </thead>
            <tbody>
              {CHAIN_TOPOLOGY.map((chain) => (
                <tr key={chain.beanName}>
                  <td className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {chain.order}
                  </td>
                  <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                    {chain.beanName}
                  </td>
                  <td className="font-mono-tabular text-xs text-[var(--accent)]">
                    {chain.matcher}
                  </td>
                  <td>
                    <Badge tone={chain.tone} mono>
                      {chain.classification}
                    </Badge>
                  </td>
                  <td className="max-w-md text-xs text-[var(--text-muted)]">
                    {chain.controls}
                  </td>
                  <td>
                    <Link
                      to={chain.routeTo}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] no-underline hover:underline"
                    >
                      <span>{chain.routeLabel}</span>
                      <ArrowRight size={14} weight="regular" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Authentic Live Telemetry Summary */}
      <section className="space-y-3" aria-labelledby="telemetry-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="telemetry-heading" className="text-base font-semibold text-[var(--text-primary)]">
              Authentic Live Telemetry Snapshot
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Aggregated strictly from persisted security_events and attack_simulations rows in the database.
            </p>
          </div>
          {user && (
            <div className="flex gap-2">
              <Link to="/inspector" className="soc-btn soc-btn-secondary text-xs no-underline">
                <MagnifyingGlass size={15} weight="regular" />
                <span>Inspect Events</span>
              </Link>
              <Link to="/monitoring" className="soc-btn soc-btn-secondary text-xs no-underline">
                <span>Full Monitoring</span>
              </Link>
            </div>
          )}
        </div>

        {error && (
          <ErrorBanner
            status={error.status}
            reasonCode={error.reasonCode}
            message={error.message}
          />
        )}

        {!user ? (
          <EmptyState
            title="Sign in to view persisted telemetry"
            description="Monitoring and Request Inspector APIs require an authenticated session (USER or ADMIN). Sign in with a demo account in Banking Simulation to inspect live security events."
            action={
              <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
                Go to Sign In
              </Link>
            }
          />
        ) : loading ? (
          <SkeletonCards count={4} />
        ) : !summary || summary.totalRequests === 0 ? (
          <EmptyState
            title="No security events recorded yet"
            description="Zero rows exist in security_events. Execute a transfer in Banking Simulation, run a probe in Protection Lab, or launch a cross-site attack in Attack Lab to populate authentic telemetry."
            action={
              <div className="flex flex-wrap gap-2">
                <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
                  Execute Banking Transfer
                </Link>
                <Link to="/protection-lab" className="soc-btn soc-btn-secondary no-underline">
                  Run Protection Probe
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">Recorded Security Events</div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {summary.totalRequests}
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                <span className="font-mono-tabular text-[var(--sem-allowed-fg)]">
                  {summary.acceptedRequests} allowed
                </span>{' '}
                /{' '}
                <span className="font-mono-tabular text-[var(--sem-danger-fg)]">
                  {summary.rejectedRequests} rejected
                </span>
              </div>
            </div>

            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">CSRF Token Rejections</div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-danger-fg)]">
                {summary.missingTokenCount + summary.invalidOrMismatchedTokenCount}
              </div>
              <div className="mt-1 font-mono-tabular text-xs text-[var(--text-muted)]">
                {summary.missingTokenCount} missing / {summary.invalidOrMismatchedTokenCount} invalid or mismatch
              </div>
            </div>

            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">Origin / Referer / Fetch Blocks</div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-warn-fg)]">
                {summary.untrustedOriginCount}
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                Header-based fail-closed rejections
              </div>
            </div>

            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">Attack Simulation Verdicts</div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {simulations.length}
              </div>
              <div className="mt-1 font-mono-tabular text-xs text-[var(--text-muted)]">
                <span className="text-[var(--sem-danger-fg)]">{exploitedCount} exploited</span> /{' '}
                <span className="text-[var(--sem-allowed-fg)]">{blockedCount} blocked</span>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

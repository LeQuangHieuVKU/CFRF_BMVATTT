import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowsClockwise, GitDiff } from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import type { ModeComparisonDto } from '../types/api';
import {
  Badge,
  ClassificationBadge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SkeletonRows,
} from '../components/UiPrimitives';

const MODE_METADATA: Record<
  string,
  { classification: string; behavior: string }
> = {
  VULNERABLE: {
    classification: 'VULNERABLE_LAB',
    behavior: 'Accepts cross-site Form POST, simple fetch(), and unsafe GET when cookies attach.',
  },
  SYNCHRONIZER_TOKEN: {
    classification: 'PRODUCTION_RECOMMENDED',
    behavior: 'Rejects cross-site requests lacking valid HttpSession-bound X-CSRF-TOKEN.',
  },
  DOUBLE_SUBMIT_NAIVE: {
    classification: 'RESEARCH_COMPARISON_ONLY',
    behavior: 'Rejects mismatched pairs, but vulnerable to attacker cookie fixation.',
  },
  DOUBLE_SUBMIT_SIGNED: {
    classification: 'PRODUCTION_RECOMMENDED',
    behavior: 'Verifies HMAC-SHA256 signature bound to session; defeats forged/replayed pairs.',
  },
  ORIGIN_VALIDATION: {
    classification: 'DEFENSE_IN_DEPTH',
    behavior: 'Strict URI scheme/host/port equality; fails closed on null or missing Origin.',
  },
  REFERER_VALIDATION: {
    classification: 'RESEARCH_COMPARISON_ONLY',
    behavior: 'Checks Referer origin; fails closed on missing Referer unless anti-pattern toggle enabled.',
  },
  FETCH_METADATA: {
    classification: 'DEFENSE_IN_DEPTH',
    behavior: 'Requires Sec-Fetch-Site: same-origin; rejects cross-site, same-site, and missing headers.',
  },
  PRODUCTION_LAYERED: {
    classification: 'PRODUCTION_RECOMMENDED',
    behavior: 'Combines Synchronizer CSRF + Origin/Sec-Fetch-Site + application/json + ownership + ACID locks.',
  },
};

export function ComparisonPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<ModeComparisonDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadComparison = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ModeComparisonDto[]>('/api/monitoring/comparison');
      setRows(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to load security comparison metrics.' }),
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const data = await apiRequest<ModeComparisonDto[]>('/api/monitoring/comparison');
        if (!cancelled) {
          setRows(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load security comparison metrics.' }),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const hasAnyRecordedData = rows.some(
    (r) => r.total > 0 || r.exploitedSimulations > 0 || r.blockedSimulations > 0,
  );

  if (!user) {
    return (
      <div>
        <PageHeader
          title="Security Comparison"
          description="Side-by-side comparison of Vulnerable Mode against each isolated defense and Production Layered Banking."
        />
        <EmptyState
          title="Authentication required"
          description="Sign in at Banking Simulation to compare real recorded outcomes across Vulnerable and Protected endpoints."
          icon={<GitDiff size={18} weight="regular" />}
          action={
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              Open Banking Simulation
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Comparison"
        description="Contrast Vulnerable Mode against every CSRF protection mechanism using real persisted requests and simulation verdicts."
        actions={
          <button
            type="button"
            onClick={() => void loadComparison()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>Refresh Comparison</span>
          </button>
        }
      />

      {error && (
        <ErrorBanner
          status={error.status}
          reasonCode={error.reasonCode}
          message={error.message}
          correlationId={error.correlationId}
        />
      )}

      {/* Comparison Chart */}
      <section className="soc-panel p-5 space-y-4" aria-labelledby="comparison-chart-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="comparison-chart-heading" className="text-base font-semibold text-[var(--text-primary)]">
              Allowed vs. Rejected Requests &amp; Simulation Outcomes by Mode
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Rendered strictly from /api/monitoring/comparison (security_events + attack_simulations)
            </p>
          </div>
          <Badge tone="muted" mono>
            AUTHENTIC DB METRICS
          </Badge>
        </div>

        {loading && rows.length === 0 ? (
          <SkeletonRows rows={5} />
        ) : !hasAnyRecordedData ? (
          <EmptyState
            title="No comparison runs recorded yet"
            description="Run cross-site attacks against Vulnerable Mode and Protected Modes in Attack Lab or Protection Lab to populate real comparison bars."
            action={
              <div className="flex flex-wrap gap-2">
                <Link to="/attack-lab" className="soc-btn soc-btn-primary no-underline">
                  Launch Attack Simulation
                </Link>
                <Link to="/protection-lab" className="soc-btn soc-btn-secondary no-underline">
                  Run Protection Probes
                </Link>
              </div>
            }
          />
        ) : (
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 10, right: 20, left: 4, bottom: 56 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="mode"
                  stroke="var(--chart-axis)"
                  interval={0}
                  angle={-22}
                  textAnchor="end"
                  height={68}
                  tick={{ fontSize: 10, fill: 'var(--chart-axis)', fontFamily: 'var(--font-mono)' }}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="var(--chart-axis)"
                  tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="allowed" name="Allowed Events" fill="var(--chart-allowed)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected Events" fill="var(--chart-rejected)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="exploitedSimulations" name="Exploited Sims" fill="var(--chart-warn)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="blockedSimulations" name="Blocked Sims" fill="var(--chart-accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Vulnerable vs. Protected Behavior Matrix */}
      <section className="soc-panel overflow-hidden" aria-labelledby="matrix-heading">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="matrix-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Vulnerable vs. Protected Behavior Matrix
          </h2>
        </div>

        {loading && rows.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Classification</th>
                  <th>Observed Total</th>
                  <th>Allowed</th>
                  <th>Rejected</th>
                  <th>Block Rate</th>
                  <th>Simulations (Exploited / Blocked)</th>
                  <th>Security Behavior</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const meta = MODE_METADATA[row.mode];
                  const blockRate =
                    row.total > 0 ? `${((row.rejected / row.total) * 100).toFixed(1)}%` : '—';
                  return (
                    <tr key={row.mode}>
                      <td className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                        {row.mode}
                      </td>
                      <td>
                        {row.mode === 'VULNERABLE' ? (
                          <Badge tone="danger" mono>
                            VULNERABLE_LAB
                          </Badge>
                        ) : (
                          <ClassificationBadge
                            classification={meta?.classification ?? 'RESEARCH_COMPARISON_ONLY'}
                          />
                        )}
                      </td>
                      <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                        {row.total}
                      </td>
                      <td className="font-mono-tabular text-xs text-[var(--sem-allowed-fg)]">
                        {row.allowed}
                      </td>
                      <td className="font-mono-tabular text-xs text-[var(--sem-danger-fg)]">
                        {row.rejected}
                      </td>
                      <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                        {blockRate}
                      </td>
                      <td className="font-mono-tabular text-xs">
                        <span className="text-[var(--sem-danger-fg)]">
                          {row.exploitedSimulations} exploited
                        </span>{' '}
                        /{' '}
                        <span className="text-[var(--sem-allowed-fg)]">
                          {row.blockedSimulations} blocked
                        </span>
                      </td>
                      <td className="max-w-sm text-xs text-[var(--text-muted)]">
                        {meta?.behavior ?? 'Custom recorded mode.'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

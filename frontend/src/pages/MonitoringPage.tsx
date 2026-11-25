import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowsClockwise, ChartBar } from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import type { MonitoringSummaryDto } from '../types/api';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SkeletonCards,
} from '../components/UiPrimitives';

export function MonitoringPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<MonitoringSummaryDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadSummary = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<MonitoringSummaryDto>('/api/monitoring/summary');
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to load monitoring telemetry.' }),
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
        const data = await apiRequest<MonitoringSummaryDto>('/api/monitoring/summary');
        if (!cancelled) {
          setSummary(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load monitoring telemetry.' }),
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

  const reasonChartData = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.byReasonCode)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [summary]);

  const modeChartData = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.byProtectionMode)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [summary]);

  if (!user) {
    return (
      <div>
        <PageHeader
          title="Security Monitoring"
          description="Authentic database-aggregated CSRF metrics, rejection reasons, and protection mode distributions."
        />
        <EmptyState
          title="Authentication required"
          description="Sign in at Banking Simulation to view real-time telemetry aggregations from security_events."
          icon={<ChartBar size={18} weight="regular" />}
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
        title="Security Monitoring"
        description="Live KPI counters and distribution charts aggregated exclusively from persisted security_events records."
        actions={
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>Refresh Telemetry</span>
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

      {loading && !summary ? (
        <SkeletonCards count={6} />
      ) : !summary || summary.totalRequests === 0 ? (
        <EmptyState
          title="No telemetry events recorded yet"
          description="Zero rows exist in security_events. All charts remain empty until you execute transfers in Banking Simulation, run probes in Protection Lab, or trigger attacks in Attack Lab."
          icon={<ChartBar size={18} weight="regular" />}
          action={
            <div className="flex flex-wrap gap-2">
              <Link to="/protection-lab" className="soc-btn soc-btn-primary no-underline">
                Run Protection Probes
              </Link>
              <Link to="/attack-lab" className="soc-btn soc-btn-secondary no-underline">
                Open Attack Lab
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* Authentic KPI Cards */}
          <section
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
            aria-label="Monitoring KPIs"
          >
            <KpiCard label="Total Requests" value={summary.totalRequests} tone="neutral" />
            <KpiCard label="Accepted (Allowed)" value={summary.acceptedRequests} tone="allowed" />
            <KpiCard label="Rejected (Blocked)" value={summary.rejectedRequests} tone="danger" />
            <KpiCard label="Missing CSRF Token" value={summary.missingTokenCount} tone="warn" />
            <KpiCard
              label="Invalid / Mismatched"
              value={summary.invalidOrMismatchedTokenCount}
              tone="danger"
            />
            <KpiCard
              label="Origin / Header Blocks"
              value={summary.untrustedOriginCount}
              tone="warn"
            />
          </section>

          {/* Recharts Charts Grid */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="soc-panel p-5 space-y-4" aria-labelledby="reasons-chart-heading">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 id="reasons-chart-heading" className="text-base font-semibold text-[var(--text-primary)]">
                    Events by Reason Code
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Exact distribution of standardized reason_code outcomes
                  </p>
                </div>
                <Badge tone="muted" mono>
                  {reasonChartData.length} codes
                </Badge>
              </div>

              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reasonChartData}
                    layout="vertical"
                    margin={{ top: 8, right: 20, left: 16, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      stroke="var(--chart-axis)"
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={175}
                      stroke="var(--chart-axis)"
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)', fontFamily: 'var(--font-mono)' }}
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
                    <Bar dataKey="count" name="Events" radius={[0, 4, 4, 0]}>
                      {reasonChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.name === 'VALID'
                              ? 'var(--chart-allowed)'
                              : 'var(--chart-rejected)'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="soc-panel p-5 space-y-4" aria-labelledby="modes-chart-heading">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 id="modes-chart-heading" className="text-base font-semibold text-[var(--text-primary)]">
                    Events by Protection Mode
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Total recorded traffic across lab chains and production banking
                  </p>
                </div>
                <Badge tone="muted" mono>
                  {modeChartData.length} modes
                </Badge>
              </div>

              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={modeChartData}
                    layout="vertical"
                    margin={{ top: 8, right: 20, left: 16, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      stroke="var(--chart-axis)"
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={165}
                      stroke="var(--chart-axis)"
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)', fontFamily: 'var(--font-mono)' }}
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
                    <Bar dataKey="count" name="Events" radius={[0, 4, 4, 0]}>
                      {modeChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.name === 'VULNERABLE'
                              ? 'var(--chart-rejected)'
                              : entry.name === 'PRODUCTION_LAYERED'
                                ? 'var(--chart-allowed)'
                                : 'var(--chart-accent)'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Exact Tabular Breakdown */}
          <section className="soc-panel overflow-hidden" aria-labelledby="breakdown-table-heading">
            <div className="border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 id="breakdown-table-heading" className="text-sm font-semibold text-[var(--text-primary)]">
                Exact Reason Code Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>Reason Code</th>
                    <th>Event Count</th>
                    <th>Share of Total</th>
                    <th>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {reasonChartData.map((row) => {
                    const pct =
                      summary.totalRequests > 0
                        ? ((row.count / summary.totalRequests) * 100).toFixed(1)
                        : '0.0';
                    return (
                      <tr key={row.name}>
                        <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                          {row.name}
                        </td>
                        <td className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                          {row.count}
                        </td>
                        <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                          {pct}%
                        </td>
                        <td>
                          <Link
                            to="/inspector"
                            className="text-xs text-[var(--accent)] no-underline hover:underline"
                          >
                            View in Inspector
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'neutral' | 'allowed' | 'danger' | 'warn';
}) {
  const color =
    tone === 'allowed'
      ? 'text-[var(--sem-allowed-fg)]'
      : tone === 'danger'
        ? 'text-[var(--sem-danger-fg)]'
        : tone === 'warn'
          ? 'text-[var(--sem-warn-fg)]'
          : 'text-[var(--text-primary)]';

  return (
    <div className="soc-panel p-4">
      <div className="text-xs text-[var(--text-muted)]">{label}</div>
      <div className={`mt-1.5 font-mono-tabular text-2xl font-semibold ${color}`}>
        {value}
      </div>
    </div>
  );
}

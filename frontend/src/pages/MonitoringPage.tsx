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
import { useI18n } from '../context/useI18n';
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
  const { t } = useI18n();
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
          title={t('Security Monitoring', 'Giám sát Bảo mật (Monitoring)')}
          description={t(
            'Authentic database-aggregated CSRF metrics, rejection reasons, and protection mode distributions.',
            'Các chỉ số CSRF tổng hợp trực tiếp từ cơ sở dữ liệu, phân bố mã lý do từ chối và chế độ phòng thủ.',
          )}
        />
        <EmptyState
          title={t('Authentication required', 'Yêu cầu đăng nhập')}
          description={t(
            'Sign in at Banking Simulation to view real-time telemetry aggregations from security_events.',
            'Hãy đăng nhập tại Ngân hàng mô phỏng để xem thống kê trực tiếp từ bảng security_events.',
          )}
          icon={<ChartBar size={18} weight="regular" />}
          action={
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              {t('Open Banking Simulation', 'Mở Ngân hàng mô phỏng')}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Security Monitoring', 'Giám sát Bảo mật (Monitoring)')}
        description={t(
          'Live KPI counters and distribution charts aggregated exclusively from persisted security_events records.',
          'Bộ đếm KPI và biểu đồ phân bố được tổng hợp hoàn toàn từ dữ liệu thật trong bảng security_events.',
        )}
        actions={
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>{t('Refresh Telemetry', 'Làm mới số liệu')}</span>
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
          title={t('No telemetry events recorded yet', 'Chưa có dữ liệu giám sát nào')}
          description={t(
            'Zero rows exist in security_events. All charts remain empty until you execute transfers in Banking Simulation, run probes in Protection Lab, or trigger attacks in Attack Lab.',
            'Bảng security_events đang trống. Hãy thực hiện chuyển tiền, chạy thử nghiệm phòng thủ hoặc mô phỏng tấn công để biểu đồ cập nhật dữ liệu thật.',
          )}
          icon={<ChartBar size={18} weight="regular" />}
          action={
            <div className="flex flex-wrap gap-2">
              <Link to="/protection-lab" className="soc-btn soc-btn-primary no-underline">
                {t('Run Protection Probes', 'Chạy thử Phòng thủ')}
              </Link>
              <Link to="/attack-lab" className="soc-btn soc-btn-secondary no-underline">
                {t('Open Attack Lab', 'Mở Phòng tấn công')}
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <section
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
            aria-label={t('Monitoring KPIs', 'Chỉ số giám sát KPI')}
          >
            <KpiCard label={t('Total Requests', 'Tổng request')} value={summary.totalRequests} tone="neutral" />
            <KpiCard label={t('Accepted (Allowed)', 'Được phép (Allowed)')} value={summary.acceptedRequests} tone="allowed" />
            <KpiCard label={t('Rejected (Blocked)', 'Bị chặn (Rejected)')} value={summary.rejectedRequests} tone="danger" />
            <KpiCard label={t('Missing CSRF Token', 'Thiếu CSRF Token')} value={summary.missingTokenCount} tone="warn" />
            <KpiCard
              label={t('Invalid / Mismatched', 'Token sai / lệch')}
              value={summary.invalidOrMismatchedTokenCount}
              tone="danger"
            />
            <KpiCard
              label={t('Origin / Header Blocks', 'Chặn Origin / Header')}
              value={summary.untrustedOriginCount}
              tone="warn"
            />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="soc-panel p-5 space-y-4" aria-labelledby="reasons-chart-heading">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 id="reasons-chart-heading" className="text-base font-semibold text-[var(--text-primary)]">
                    {t('Events by Reason Code', 'Sự kiện theo Mã lý do (Reason Code)')}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t(
                      'Exact distribution of standardized reason_code outcomes',
                      'Phân bố chính xác các mã kết quả chuẩn hóa trong cơ sở dữ liệu',
                    )}
                  </p>
                </div>
                <Badge tone="muted" mono>
                  {reasonChartData.length} {t('codes', 'mã')}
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
                    <Bar dataKey="count" name={t('Events', 'Số sự kiện')} radius={[0, 4, 4, 0]}>
                      {reasonChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.name === 'VALID' ? 'var(--chart-allowed)' : 'var(--chart-rejected)'}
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
                    {t('Events by Protection Mode', 'Sự kiện theo Chế độ phòng thủ')}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t(
                      'Total recorded traffic across lab chains and production banking',
                      'Tổng lưu lượng đã ghi qua các chuỗi lab và ngân hàng Production',
                    )}
                  </p>
                </div>
                <Badge tone="muted" mono>
                  {modeChartData.length} {t('modes', 'chế độ')}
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
                    <Bar dataKey="count" name={t('Events', 'Số sự kiện')} radius={[0, 4, 4, 0]}>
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

          <section className="soc-panel overflow-hidden" aria-labelledby="breakdown-table-heading">
            <div className="border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 id="breakdown-table-heading" className="text-sm font-semibold text-[var(--text-primary)]">
                {t('Exact Reason Code Breakdown', 'Bảng phân rã chi tiết theo Mã lý do')}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>{t('Reason Code', 'Mã lý do')}</th>
                    <th>{t('Event Count', 'Số lượng')}</th>
                    <th>{t('Share of Total', 'Tỷ trọng')}</th>
                    <th>{t('Inspect', 'Kiểm tra')}</th>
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
                        <td className="font-mono-tabular text-xs text-[var(--text-primary)]">{row.name}</td>
                        <td className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                          {row.count}
                        </td>
                        <td className="font-mono-tabular text-xs text-[var(--text-muted)]">{pct}%</td>
                        <td>
                          <Link
                            to="/inspector"
                            className="text-xs text-[var(--accent)] no-underline hover:underline"
                          >
                            {t('View in Inspector', 'Xem trong Inspector')}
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
      <div className={`mt-1.5 font-mono-tabular text-2xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

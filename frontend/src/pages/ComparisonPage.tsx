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
import { useI18n } from '../context/useI18n';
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
  { classification: string; behaviorEn: string; behaviorVi: string }
> = {
  VULNERABLE: {
    classification: 'VULNERABLE_LAB',
    behaviorEn: 'Accepts cross-site Form POST, simple fetch(), and unsafe GET when cookies attach.',
    behaviorVi: 'Chấp nhận Form POST, simple fetch() và GET xuyên trang khi trình duyệt đính kèm cookie.',
  },
  SYNCHRONIZER_TOKEN: {
    classification: 'PRODUCTION_RECOMMENDED',
    behaviorEn: 'Rejects cross-site requests lacking valid HttpSession-bound X-CSRF-TOKEN.',
    behaviorVi: 'Chặn request xuyên trang thiếu hoặc sai X-CSRF-TOKEN gắn với HttpSession.',
  },
  DOUBLE_SUBMIT_NAIVE: {
    classification: 'RESEARCH_COMPARISON_ONLY',
    behaviorEn: 'Rejects mismatched pairs, but vulnerable to attacker cookie fixation.',
    behaviorVi: 'Chặn cặp lệch nhau nhưng dễ bị vượt qua khi kẻ tấn công cố định cookie (cookie fixation).',
  },
  DOUBLE_SUBMIT_SIGNED: {
    classification: 'PRODUCTION_RECOMMENDED',
    behaviorEn: 'Verifies HMAC-SHA256 signature bound to session; defeats forged/replayed pairs.',
    behaviorVi: 'Xác thực chữ ký HMAC-SHA256 gắn với session; chống giả mạo và phát lại xuyên phiên.',
  },
  ORIGIN_VALIDATION: {
    classification: 'DEFENSE_IN_DEPTH',
    behaviorEn: 'Strict URI scheme/host/port equality; fails closed on null or missing Origin.',
    behaviorVi: 'So khớp chính xác scheme/host/port của Origin; chặn mặc định khi thiếu hoặc Origin: null.',
  },
  REFERER_VALIDATION: {
    classification: 'RESEARCH_COMPARISON_ONLY',
    behaviorEn: 'Checks Referer origin; fails closed on missing Referer unless anti-pattern toggle enabled.',
    behaviorVi: 'Kiểm tra nguồn Referer; chặn mặc định khi thiếu Referer trừ khi bật công tắc nghiên cứu.',
  },
  FETCH_METADATA: {
    classification: 'DEFENSE_IN_DEPTH',
    behaviorEn: 'Requires Sec-Fetch-Site: same-origin; rejects cross-site, same-site, and missing headers.',
    behaviorVi: 'Yêu cầu Sec-Fetch-Site: same-origin; từ chối cross-site, same-site và khi thiếu header.',
  },
  PRODUCTION_LAYERED: {
    classification: 'PRODUCTION_RECOMMENDED',
    behaviorEn: 'Combines Synchronizer CSRF + Origin/Sec-Fetch-Site + application/json + ownership + ACID locks.',
    behaviorVi: 'Kết hợp đa lớp: Synchronizer CSRF + Origin/Sec-Fetch-Site + application/json + chủ tài khoản + khóa ACID.',
  },
};

export function ComparisonPage() {
  const { user } = useAuth();
  const { t } = useI18n();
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
          title={t('Security Comparison', 'So sánh Cơ chế Bảo mật')}
          description={t(
            'Side-by-side comparison of Vulnerable Mode against each isolated defense and Production Layered Banking.',
            'So sánh trực tiếp chế độ Lỗ hổng với từng cơ chế phòng thủ cô lập và Ngân hàng Production đa lớp.',
          )}
        />
        <EmptyState
          title={t('Authentication required', 'Yêu cầu đăng nhập')}
          description={t(
            'Sign in at Banking Simulation to compare real recorded outcomes across Vulnerable and Protected endpoints.',
            'Hãy đăng nhập tại Ngân hàng mô phỏng để đối chiếu số liệu thực tế giữa các endpoint Lỗ hổng và Phòng thủ.',
          )}
          icon={<GitDiff size={18} weight="regular" />}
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
        title={t('Security Comparison', 'So sánh Cơ chế Bảo mật')}
        description={t(
          'Contrast Vulnerable Mode against every CSRF protection mechanism using real persisted requests and simulation verdicts.',
          'Đối chiếu chế độ Lỗ hổng với từng cơ chế chống CSRF dựa trên các request và kết quả mô phỏng thật trong cơ sở dữ liệu.',
        )}
        actions={
          <button
            type="button"
            onClick={() => void loadComparison()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>{t('Refresh Comparison', 'Làm mới so sánh')}</span>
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

      <section className="soc-panel p-5 space-y-4" aria-labelledby="comparison-chart-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="comparison-chart-heading" className="text-base font-semibold text-[var(--text-primary)]">
              {t(
                'Allowed vs. Rejected Requests & Simulation Outcomes by Mode',
                'So sánh Request Cho phép / Bị chặn & Kết quả Mô phỏng theo từng cơ chế',
              )}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t(
                'Rendered strictly from /api/monitoring/comparison (security_events + attack_simulations)',
                'Tổng hợp trực tiếp từ /api/monitoring/comparison (security_events + attack_simulations)',
              )}
            </p>
          </div>
          <Badge tone="muted" mono>
            {t('AUTHENTIC DB METRICS', 'DỮ LIỆU DB THẬT')}
          </Badge>
        </div>

        {loading && rows.length === 0 ? (
          <SkeletonRows rows={5} />
        ) : !hasAnyRecordedData ? (
          <EmptyState
            title={t('No comparison runs recorded yet', 'Chưa có dữ liệu so sánh nào')}
            description={t(
              'Run cross-site attacks against Vulnerable Mode and Protected Modes in Attack Lab or Protection Lab to populate real comparison bars.',
              'Hãy chạy thử tấn công xuyên trang vào chế độ Lỗ hổng và các chế độ Phòng thủ để điền biểu đồ so sánh thực tế.',
            )}
            action={
              <div className="flex flex-wrap gap-2">
                <Link to="/attack-lab" className="soc-btn soc-btn-primary no-underline">
                  {t('Launch Attack Simulation', 'Chạy mô phỏng tấn công')}
                </Link>
                <Link to="/protection-lab" className="soc-btn soc-btn-secondary no-underline">
                  {t('Run Protection Probes', 'Thử cơ chế phòng thủ')}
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
                <Bar dataKey="allowed" name={t('Allowed Events', 'Sự kiện cho phép')} fill="var(--chart-allowed)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" name={t('Rejected Events', 'Sự kiện bị chặn')} fill="var(--chart-rejected)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="exploitedSimulations" name={t('Exploited Sims', 'Mô phỏng bị hack')} fill="var(--chart-warn)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="blockedSimulations" name={t('Blocked Sims', 'Mô phỏng đã chặn')} fill="var(--chart-accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="soc-panel overflow-hidden" aria-labelledby="matrix-heading">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="matrix-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            {t('Vulnerable vs. Protected Behavior Matrix', 'Ma trận hành vi Lỗ hổng vs. Phòng thủ')}
          </h2>
        </div>

        {loading && rows.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>{t('Mode', 'Chế độ')}</th>
                  <th>{t('Classification', 'Phân loại')}</th>
                  <th>{t('Observed Total', 'Tổng ghi nhận')}</th>
                  <th>{t('Allowed', 'Cho phép')}</th>
                  <th>{t('Rejected', 'Bị chặn')}</th>
                  <th>{t('Block Rate', 'Tỷ lệ chặn')}</th>
                  <th>{t('Simulations (Exploited / Blocked)', 'Mô phỏng (Bị hack / Đã chặn)')}</th>
                  <th>{t('Security Behavior', 'Hành vi bảo mật')}</th>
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
                      <td className="font-mono-tabular text-xs text-[var(--text-primary)]">{row.total}</td>
                      <td className="font-mono-tabular text-xs text-[var(--sem-allowed-fg)]">{row.allowed}</td>
                      <td className="font-mono-tabular text-xs text-[var(--sem-danger-fg)]">{row.rejected}</td>
                      <td className="font-mono-tabular text-xs text-[var(--text-primary)]">{blockRate}</td>
                      <td className="font-mono-tabular text-xs">
                        <span className="text-[var(--sem-danger-fg)]">
                          {row.exploitedSimulations} {t('exploited', 'bị hack')}
                        </span>{' '}
                        /{' '}
                        <span className="text-[var(--sem-allowed-fg)]">
                          {row.blockedSimulations} {t('blocked', 'đã chặn')}
                        </span>
                      </td>
                      <td className="max-w-sm text-xs text-[var(--text-muted)]">
                        {meta ? t(meta.behaviorEn, meta.behaviorVi) : t('Custom recorded mode.', 'Chế độ tùy chỉnh.')}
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

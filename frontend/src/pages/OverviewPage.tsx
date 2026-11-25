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
import { useI18n } from '../context/useI18n';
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
  controlsEn: string;
  controlsVi: string;
  routeTo: string;
  routeLabelEn: string;
  routeLabelVi: string;
}

const CHAIN_TOPOLOGY: ChainTopologyItem[] = [
  {
    order: '@Order(1)',
    beanName: 'vulnerableLabFilterChain',
    matcher: '/api/lab/vulnerable/**',
    classification: 'VULNERABLE_LAB',
    tone: 'danger',
    controlsEn: 'Session cookie auth only; CSRF disabled; loopback 127.0.0.1 guard; lab profile + flag gated.',
    controlsVi: 'Chỉ xác thực bằng session cookie; tắt CSRF; giới hạn loopback 127.0.0.1; khóa sau profile lab + flag.',
    routeTo: '/attack-lab',
    routeLabelEn: 'Open Attack Lab',
    routeLabelVi: 'Mở Phòng tấn công',
  },
  {
    order: '@Order(2)',
    beanName: 'synchronizerLabFilterChain',
    matcher: '/api/lab/protected/synchronizer/**',
    classification: 'PRODUCTION_RECOMMENDED',
    tone: 'allowed',
    controlsEn: 'Isolated Spring Security native HttpSessionCsrfTokenRepository with XOR BREACH masking.',
    controlsVi: 'Chuỗi cô lập dùng HttpSessionCsrfTokenRepository chuẩn của Spring Security kèm XOR BREACH masking.',
    routeTo: '/protection-lab',
    routeLabelEn: 'Test Synchronizer',
    routeLabelVi: 'Thử Synchronizer',
  },
  {
    order: '@Order(3)',
    beanName: 'customLabFilterChain',
    matcher: '/api/lab/protected/**',
    classification: 'ISOLATED_DEFENSES',
    tone: 'warn',
    controlsEn: 'LabProtectionFilter dispatching Naive/Signed Double Submit, Origin, Referer, Fetch Metadata; fail-closed.',
    controlsVi: 'LabProtectionFilter điều phối Naive/Signed Double Submit, Origin, Referer, Fetch Metadata; mặc định fail-closed.',
    routeTo: '/protection-lab',
    routeLabelEn: 'Open Protection Lab',
    routeLabelVi: 'Mở Phòng thủ CSRF',
  },
  {
    order: '@Order(4)',
    beanName: 'coreAppFilterChain',
    matcher: '/** (Banking, Telemetry, Admin)',
    classification: 'PRODUCTION_LAYERED',
    tone: 'accent',
    controlsEn: 'Synchronizer CSRF + ProductionDefenseFilter (Origin/Sec-Fetch-Site/JSON) + Ownership + Role RBAC.',
    controlsVi: 'Phòng thủ đa lớp: Synchronizer CSRF + Origin/Sec-Fetch-Site/JSON + kiểm tra chủ tài khoản + phân quyền RBAC.',
    routeTo: '/banking',
    routeLabelEn: 'Open Banking',
    routeLabelVi: 'Mở Ngân hàng',
  },
];

export function OverviewPage() {
  const { user, cookiePolicy, vulnerableActive } = useAuth();
  const { t } = useI18n();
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
        title={t('Security Operations Overview', 'Tổng quan Vận hành Bảo mật')}
        description={t(
          'Active CSRF defense posture, 4-chain Spring Security topology, and live database-backed telemetry.',
          'Trạng thái phòng thủ CSRF hiện hành, kiến trúc 4 chuỗi Spring Security và dữ liệu giám sát trực tiếp từ cơ sở dữ liệu.',
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              <Bank size={16} weight="regular" />
              <span>{t('Banking Simulation', 'Ngân hàng mô phỏng')}</span>
            </Link>
            <Link to="/attack-lab" className="soc-btn soc-btn-secondary no-underline">
              <Crosshair size={16} weight="regular" />
              <span>{t('Attack Lab', 'Phòng tấn công')}</span>
            </Link>
          </div>
        }
      />

      {/* Active Security Posture Strip */}
      <section
        className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
        aria-label={t('Active security posture', 'Trạng thái bảo mật hiện hành')}
      >
        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t('Session Identity', 'Danh tính phiên')}</span>
            <ShieldCheck size={16} weight="regular" />
          </div>
          <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
            {user ? user.username : t('Unauthenticated', 'Chưa đăng nhập')}
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>{t('Role:', 'Vai trò:')}</span>
            <Badge tone={user?.role === 'ADMIN' ? 'accent' : 'muted'} mono>
              {user ? user.role : 'GUEST'}
            </Badge>
          </div>
        </div>

        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t('Session Cookie Policy', 'Chính sách Cookie phiên')}</span>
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
            <span>{t('Vulnerable Chain 1', 'Chuỗi Lỗ hổng (Chain 1)')}</span>
            <ShieldWarning size={16} weight="regular" />
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={vulnerableActive ? 'danger' : 'allowed'} mono>
              {vulnerableActive
                ? t('ACTIVE (LOOPBACK)', 'ĐANG BẬT (CỤC BỘ)')
                : t('DISABLED', 'ĐÃ TẮT')}
            </Badge>
          </div>
          <div className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {t('Attacker origin:', 'Nguồn hacker:')} 127.0.0.1:5174
          </div>
        </div>

        <div className="soc-panel p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t('Trusted Browser Origin', 'Origin trình duyệt tin cậy')}</span>
            <Pulse size={16} weight="regular" />
          </div>
          <div className="font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
            http://localhost:5173
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {t('Proxy preserves Origin & Sec-Fetch-*', 'Proxy giữ nguyên Origin & Sec-Fetch-*')}
          </div>
        </div>
      </section>

      {/* 4-Chain Spring Security Topology */}
      <section className="soc-panel overflow-hidden" aria-labelledby="topology-heading">
        <div className="flex flex-col gap-1 border-b border-[var(--border-subtle)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="topology-heading" className="text-base font-semibold text-[var(--text-primary)]">
              {t('Consolidated 4-Chain SecurityFilterChain Topology', 'Kiến trúc 4 chuỗi SecurityFilterChain cô lập')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t(
                'Every banking, lab, and auth request traverses RequestRecordingFilter before entering exactly one disjoint chain.',
                'Mọi request ngân hàng, lab và xác thực đều đi qua RequestRecordingFilter trước khi vào duy nhất một chuỗi bảo mật.',
              )}
            </p>
          </div>
          <Badge tone="muted" mono>
            {t('ZERO-SECRET TELEMETRY', 'KHÔNG LƯU SECRET')}
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="soc-table">
            <thead>
              <tr>
                <th>{t('Order', 'Thứ tự')}</th>
                <th>{t('Security Chain', 'Chuỗi bảo mật')}</th>
                <th>{t('Path Matcher', 'Đường dẫn áp dụng')}</th>
                <th>{t('Profile / Mode', 'Chế độ')}</th>
                <th>{t('Enforced Controls', 'Cơ chế thực thi')}</th>
                <th>{t('Workspace', 'Khu vực')}</th>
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
                    {t(chain.controlsEn, chain.controlsVi)}
                  </td>
                  <td>
                    <Link
                      to={chain.routeTo}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] no-underline hover:underline"
                    >
                      <span>{t(chain.routeLabelEn, chain.routeLabelVi)}</span>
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
              {t('Authentic Live Telemetry Snapshot', 'Tổng hợp dữ liệu giám sát trực tiếp')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t(
                'Aggregated strictly from persisted security_events and attack_simulations rows in the database.',
                'Tổng hợp trực tiếp từ dữ liệu thật trong bảng security_events và attack_simulations.',
              )}
            </p>
          </div>
          {user && (
            <div className="flex gap-2">
              <Link to="/inspector" className="soc-btn soc-btn-secondary text-xs no-underline">
                <MagnifyingGlass size={15} weight="regular" />
                <span>{t('Inspect Events', 'Soi gói tin')}</span>
              </Link>
              <Link to="/monitoring" className="soc-btn soc-btn-secondary text-xs no-underline">
                <span>{t('Full Monitoring', 'Xem biểu đồ đầy đủ')}</span>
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
            title={t('Sign in to view persisted telemetry', 'Đăng nhập để xem dữ liệu giám sát')}
            description={t(
              'Monitoring and Request Inspector APIs require an authenticated session (USER or ADMIN). Sign in with a demo account in Banking Simulation to inspect live security events.',
              'Các API giám sát và soi gói tin yêu cầu phiên đã đăng nhập (USER hoặc ADMIN). Hãy đăng nhập bằng tài khoản demo (ví dụ alice / Password123!) tại Ngân hàng mô phỏng.',
            )}
            action={
              <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
                {t('Go to Sign In', 'Đi tới trang Đăng nhập')}
              </Link>
            }
          />
        ) : loading ? (
          <SkeletonCards count={4} />
        ) : !summary || summary.totalRequests === 0 ? (
          <EmptyState
            title={t('No security events recorded yet', 'Chưa có sự kiện bảo mật nào được ghi nhận')}
            description={t(
              'Zero rows exist in security_events. Execute a transfer in Banking Simulation, run a probe in Protection Lab, or launch a cross-site attack in Attack Lab to populate authentic telemetry.',
              'Bảng security_events hiện đang trống. Hãy thực hiện chuyển tiền, chạy thử nghiệm tại Phòng thủ CSRF hoặc mô phỏng tấn công tại Phòng tấn công để tạo dữ liệu thật.',
            )}
            action={
              <div className="flex flex-wrap gap-2">
                <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
                  {t('Execute Banking Transfer', 'Thực hiện chuyển tiền')}
                </Link>
                <Link to="/protection-lab" className="soc-btn soc-btn-secondary no-underline">
                  {t('Run Protection Probe', 'Chạy thử phòng thủ')}
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">
                {t('Recorded Security Events', 'Tổng sự kiện đã ghi')}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {summary.totalRequests}
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                <span className="font-mono-tabular text-[var(--sem-allowed-fg)]">
                  {summary.acceptedRequests} {t('allowed', 'cho phép')}
                </span>{' '}
                /{' '}
                <span className="font-mono-tabular text-[var(--sem-danger-fg)]">
                  {summary.rejectedRequests} {t('rejected', 'bị chặn')}
                </span>
              </div>
            </div>

            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">
                {t('CSRF Token Rejections', 'Chặn do lỗi CSRF Token')}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-danger-fg)]">
                {summary.missingTokenCount + summary.invalidOrMismatchedTokenCount}
              </div>
              <div className="mt-1 font-mono-tabular text-xs text-[var(--text-muted)]">
                {summary.missingTokenCount} {t('missing', 'thiếu')} / {summary.invalidOrMismatchedTokenCount}{' '}
                {t('invalid or mismatch', 'sai hoặc không khớp')}
              </div>
            </div>

            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">
                {t('Origin / Referer / Fetch Blocks', 'Chặn do Origin / Referer / Fetch')}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-warn-fg)]">
                {summary.untrustedOriginCount}
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                {t('Header-based fail-closed rejections', 'Từ chối theo chính sách header fail-closed')}
              </div>
            </div>

            <div className="soc-panel p-4">
              <div className="text-xs text-[var(--text-muted)]">
                {t('Attack Simulation Verdicts', 'Kết quả mô phỏng tấn công')}
              </div>
              <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {simulations.length}
              </div>
              <div className="mt-1 font-mono-tabular text-xs text-[var(--text-muted)]">
                <span className="text-[var(--sem-danger-fg)]">
                  {exploitedCount} {t('exploited', 'bị khai thác')}
                </span>{' '}
                /{' '}
                <span className="text-[var(--sem-allowed-fg)]">
                  {blockedCount} {t('blocked', 'đã chặn')}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

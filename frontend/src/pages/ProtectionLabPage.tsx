import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowSquareOut,
  CheckCircle,
  Cookie,
  Key,
  Play,
  ShieldCheck,
  ShieldSlash,
  Warning,
} from '@phosphor-icons/react';
import { apiRequest, fetchCsrfToken, rawLabProbe, type RawProbeResult } from '../api/client';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import type {
  AccountDto,
  DirectoryEntryDto,
  LabTokenResponse,
  MechanismSpec,
} from '../types/api';
import {
  Badge,
  ClassificationBadge,
  DecisionBadge,
  EmptyState,
  ErrorBanner,
  HttpStatusBadge,
  PageHeader,
  SkeletonCards,
} from '../components/UiPrimitives';
import { formatCurrency } from '../utils/format';
import { setResearchLabCookie } from '../utils/labCookies';

interface ProbeLogEntry {
  id: number;
  mechanismId: string;
  scenario: string;
  endpoint: string;
  result: RawProbeResult;
  timestamp: string;
}

const SERVER_MECHANISM_IDS = new Set([
  'SYNCHRONIZER_TOKEN',
  'DOUBLE_SUBMIT_NAIVE',
  'DOUBLE_SUBMIT_SIGNED',
  'ORIGIN_VALIDATION',
  'REFERER_VALIDATION',
  'FETCH_METADATA',
]);

const MECH_VI: Record<string, { name: string; summary: string; limitations: string; layer: string }> = {
  SYNCHRONIZER_TOKEN: {
    name: 'Mẫu Synchronizer Token (Spring Security)',
    summary: 'Lưu token bí mật trong HttpSession phía server và đối chiếu với header X-CSRF-TOKEN (hoặc _csrf) bằng XOR BREACH masking.',
    limitations: 'Cần lưu trạng thái session phía server (stateful); nên kết hợp thêm SameSite và kiểm tra Origin.',
    layer: 'Server Filter (Chain 2)',
  },
  DOUBLE_SUBMIT_NAIVE: {
    name: 'Double Submit Cookie đơn giản (Chỉ nghiên cứu)',
    summary: 'So sánh trực tiếp giá trị cookie XSRF-NAIVE-TOKEN và header X-CSRF-TOKEN khớp nhau mà không ký mật mã.',
    limitations: 'Bị vượt qua nếu kẻ tấn công chèn/cố định cookie cùng cặp giá trị (cookie fixation) từ subdomain hoặc HTTP.',
    layer: 'Server Filter (Chain 3)',
  },
  DOUBLE_SUBMIT_SIGNED: {
    name: 'Signed Double Submit Cookie (HMAC-SHA256)',
    summary: 'Gắn chữ ký HMAC-SHA256 ràng buộc với ID phiên hiện tại; chống giả mạo và chống dùng lại token giữa các session.',
    limitations: 'Cần quản lý khóa bí mật HMAC an toàn và kết hợp khóa session để ngăn phát lại xuyên phiên.',
    layer: 'Server Filter (Chain 3)',
  },
  ORIGIN_VALIDATION: {
    name: 'Kiểm tra Header Origin (Exact Match)',
    summary: 'Đối chiếu chính xác scheme + host + port của header Origin với danh sách nguồn tin cậy (http://localhost:5173).',
    limitations: 'Từ chối mặc định (fail-closed) khi thiếu Origin hoặc Origin: null; khuyến nghị làm lớp phòng thủ chiều sâu.',
    layer: 'Server Filter (Chain 3)',
  },
  REFERER_VALIDATION: {
    name: 'Kiểm tra Header Referer (Chỉ nghiên cứu)',
    summary: 'Trích xuất origin từ header Referer để so sánh nguồn gốc request; mặc định chặn khi thiếu Referer.',
    limitations: 'Dễ bị lược bỏ bởi thẻ meta no-referrer hoặc chính sách quyền riêng tư; không dùng làm phòng thủ đơn độc.',
    layer: 'Server Filter (Chain 3)',
  },
  FETCH_METADATA: {
    name: 'Fetch Metadata (Sec-Fetch-Site)',
    summary: 'Kiểm tra header do trình duyệt hiện đại tự gắn (Sec-Fetch-Site: same-origin) và chặn mọi request cross-site.',
    limitations: 'Trình duyệt cũ hoặc client phi trình duyệt không gửi Sec-Fetch-Site sẽ bị chặn theo cơ chế fail-closed.',
    layer: 'Server Filter (Chain 3)',
  },
};

export function ProtectionLabPage() {
  const { user, cookiePolicy } = useAuth();
  const { lang, t } = useI18n();
  const [mechanisms, setMechanisms] = useState<MechanismSpec[]>([]);
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [directory, setDirectory] = useState<DirectoryEntryDto[]>([]);
  const [selectedId, setSelectedId] = useState<string>('SYNCHRONIZER_TOKEN');
  const [fromAccount, setFromAccount] = useState<string>('');
  const [toAccount, setToAccount] = useState<string>('');
  const [amount, setAmount] = useState<string>('25.00');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<{ status?: number; reasonCode?: string; message: string } | null>(null);
  const [runningScenario, setRunningScenario] = useState<string | null>(null);
  const [probeLogs, setProbeLogs] = useState<ProbeLogEntry[]>([]);
  const [lastTokenMeta, setLastTokenMeta] = useState<LabTokenResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const [mechs, accs, dir] = await Promise.all([
          apiRequest<MechanismSpec[]>('/api/lab/protected/mechanisms'),
          apiRequest<AccountDto[]>('/api/bank/accounts'),
          apiRequest<DirectoryEntryDto[]>('/api/bank/accounts/directory'),
        ]);
        if (cancelled) return;
        setMechanisms(mechs);
        setAccounts(accs);
        setDirectory(dir);
        setLoadError(null);
        if (accs.length > 0) {
          setFromAccount((prev) =>
            prev && accs.some((a) => a.accountNumber === prev) ? prev : accs[0].accountNumber,
          );
        }
        if (dir.length > 0) {
          setToAccount((prev) => {
            if (prev && dir.some((d) => d.accountNumber === prev)) return prev;
            const external = dir.find((d) => d.ownerUsername !== user.username) ?? dir[0];
            return external.accountNumber;
          });
        }
      } catch (err) {
        if (!cancelled) {
          const e = err as { status?: number; reasonCode?: string; message?: string };
          setLoadError({
            status: e.status,
            reasonCode: e.reasonCode,
            message: e.message ?? 'Failed to load Protection Lab configuration.',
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

  const serverMechanisms = mechanisms.filter((m) => SERVER_MECHANISM_IDS.has(m.id));
  const sameSiteSpec = mechanisms.find((m) => m.id === 'SAMESITE_COOKIE');
  const activeSpec =
    serverMechanisms.find((m) => m.id === selectedId) ?? serverMechanisms[0] ?? null;

  const refreshAccounts = async () => {
    try {
      const accs = await apiRequest<AccountDto[]>('/api/bank/accounts');
      setAccounts(accs);
    } catch {
      // ignore secondary refresh error
    }
  };

  const runProbe = async (scenario: string) => {
    if (!activeSpec || !fromAccount || !toAccount) return;
    setRunningScenario(scenario);
    setLastTokenMeta(null);

    try {
      const formBody = new URLSearchParams({
        fromAccountNumber: fromAccount,
        toAccountNumber: toAccount,
        amount: amount || '25.00',
        note: `Protection Lab probe: ${activeSpec.id} (${scenario})`,
      });

      const headers: Record<string, string> = {
        'Content-Type': 'application/x-www-form-urlencoded',
      };

      if (activeSpec.id === 'SYNCHRONIZER_TOKEN') {
        if (scenario === 'valid') {
          const csrf = await fetchCsrfToken(true);
          headers[csrf.headerName || 'X-CSRF-TOKEN'] = csrf.token;
        } else if (scenario === 'invalid-token') {
          headers['X-CSRF-TOKEN'] = 'forged-invalid-synchronizer-token-demo';
        }
      } else if (activeSpec.id === 'DOUBLE_SUBMIT_NAIVE') {
        if (scenario === 'valid') {
          const tok = await apiRequest<LabTokenResponse>(
            '/api/lab/protected/double-submit-naive/token',
          );
          setLastTokenMeta(tok);
          headers[tok.headerName || 'X-CSRF-TOKEN'] = tok.token;
        } else if (scenario === 'missing-token') {
          await apiRequest<LabTokenResponse>(
            '/api/lab/protected/double-submit-naive/token',
          );
        } else if (scenario === 'invalid-token') {
          await apiRequest<LabTokenResponse>(
            '/api/lab/protected/double-submit-naive/token',
          );
          headers['X-CSRF-TOKEN'] = 'mismatched-naive-token-value';
        } else if (scenario === 'naive-fixation') {
          setResearchLabCookie('XSRF-NAIVE-TOKEN', 'attacker-fixed-cookie-value');
          headers['X-CSRF-TOKEN'] = 'attacker-fixed-cookie-value';
        }
      } else if (activeSpec.id === 'DOUBLE_SUBMIT_SIGNED') {
        if (scenario === 'valid') {
          const tok = await apiRequest<LabTokenResponse>(
            '/api/lab/protected/double-submit-signed/token',
          );
          setLastTokenMeta(tok);
          headers[tok.headerName || 'X-CSRF-TOKEN'] = tok.token;
        } else if (scenario === 'missing-token') {
          await apiRequest<LabTokenResponse>(
            '/api/lab/protected/double-submit-signed/token',
          );
        } else if (scenario === 'invalid-token') {
          await apiRequest<LabTokenResponse>(
            '/api/lab/protected/double-submit-signed/token',
          );
          headers['X-CSRF-TOKEN'] = 'tampered-header-value.bad-signature';
        } else if (scenario === 'signed-fixation') {
          setResearchLabCookie('XSRF-SIGNED-TOKEN', 'attacker-fixed-cookie-value');
          headers['X-CSRF-TOKEN'] = 'attacker-fixed-cookie-value';
        }
      }

      const result = await rawLabProbe(activeSpec.endpoint, {
        method: 'POST',
        headers,
        body: formBody.toString(),
      });

      setProbeLogs((prev) => [
        {
          id: Date.now(),
          mechanismId: activeSpec.id,
          scenario,
          endpoint: activeSpec.endpoint,
          result,
          timestamp: new Date().toISOString(),
        },
        ...prev.slice(0, 14),
      ]);

      if (result.ok) {
        await refreshAccounts();
      }
    } finally {
      setRunningScenario(null);
    }
  };

  if (!user) {
    return (
      <div>
        <PageHeader
          title={t('Protection Lab', 'Phòng thủ CSRF (Protection Lab)')}
          description={t(
            'Evaluate all 6 server-validated CSRF defenses in isolation alongside browser-enforced SameSite cookie policy.',
            'Kiểm thử độc lập 6 cơ chế phòng thủ phía server cùng chính sách SameSite cookie do trình duyệt thực thi.',
          )}
        />
        <EmptyState
          title={t('Authentication required', 'Yêu cầu đăng nhập')}
          description={t(
            'Sign in to a demo account in Banking Simulation to issue session cookies and execute live protection probes against Chains 2 and 3.',
            'Hãy đăng nhập tài khoản demo tại Ngân hàng mô phỏng để nhận session cookie trước khi kiểm thử Chain 2 và Chain 3.',
          )}
          icon={<ShieldCheck size={18} weight="regular" />}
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
        title={t('Protection Lab', 'Phòng thủ CSRF (Protection Lab)')}
        description={t(
          'Execute isolated tests against each server-validated defense (Chains 2 & 3) and inspect browser-enforced SameSite cookie issuance.',
          'Kiểm thử độc lập từng cơ chế phòng thủ phía server (Chain 2 & 3) và quan sát chính sách cấp cookie SameSite ở tầng trình duyệt.',
        )}
        actions={
          <Link to="/inspector" className="soc-btn soc-btn-secondary no-underline">
            {t('Open Request Inspector', 'Mở Soi gói tin HTTP')}
          </Link>
        }
      />

      {loadError && (
        <ErrorBanner
          status={loadError.status}
          reasonCode={loadError.reasonCode}
          message={loadError.message}
        />
      )}

      {/* Browser-Enforced SameSite Cookie Policy Card */}
      <section className="soc-panel p-5" aria-labelledby="samesite-heading">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Cookie size={18} weight="regular" className="text-[var(--sem-warn-fg)]" />
              <h2 id="samesite-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {t(
                  sameSiteSpec?.name ?? 'SameSite Cookie Attribute (Strict / Lax / None)',
                  'Thuộc tính Cookie SameSite (Strict / Lax / None)',
                )}
              </h2>
              <ClassificationBadge classification="DEFENSE_IN_DEPTH" />
              <Badge tone="muted" mono>
                {t('Browser Cookie Issuance (Set-Cookie)', 'Cấp Cookie trình duyệt (Set-Cookie)')}
              </Badge>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              <strong className="text-[var(--text-primary)]">
                {t('Not an endpoint filter:', 'Không phải filter của endpoint:')}
              </strong>{' '}
              {t(
                'SameSite is emitted on Set-Cookie: JSESSIONID at authentication time and enforced strictly by the victim browser when deciding whether to attach cookies to cross-site requests (127.0.0.1:5174 to localhost:5173).',
                'SameSite được gắn trong header Set-Cookie: JSESSIONID khi đăng nhập và do trình duyệt nạn nhân quyết định có đính kèm cookie sang request cross-site (127.0.0.1:5174 -> localhost:5173) hay không.',
              )}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {t(
                sameSiteSpec?.limitations ??
                  'Lax still sends cookies on top-level cross-site GET navigations; None provides zero CSRF defense and requires Secure.',
                'SameSite=Lax vẫn gửi cookie cho điều hướng GET cấp cao nhất; SameSite=None không chống CSRF và bắt buộc kèm cờ Secure.',
              )}
            </p>
          </div>

          <div className="soc-elevated p-3.5 min-w-[270px] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">
                {t('Active SameSite Policy', 'Chế độ SameSite hiện tại')}
              </span>
              <Badge
                tone={
                  cookiePolicy?.configuredSameSite?.toLowerCase() === 'none'
                    ? 'danger'
                    : cookiePolicy?.configuredSameSite?.toLowerCase() === 'strict'
                      ? 'allowed'
                      : 'warn'
                }
                mono
              >
                {cookiePolicy?.configuredSameSite ?? 'Lax'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">HttpOnly / Secure</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {cookiePolicy ? `${String(cookiePolicy.httpOnly)} / ${String(cookiePolicy.secureFlagActive)}` : 'true / false'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">{t('Target Test Route', 'Endpoint kiểm chứng')}</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">/api/lab/vulnerable/*</span>
            </div>
            <div className="pt-1.5 flex flex-wrap gap-2">
              <Link to="/tests" className="soc-btn soc-btn-secondary text-xs py-1 px-2.5 no-underline">
                {t('Configure Policy (Admin)', 'Cấu hình SameSite (Admin)')}
              </Link>
              <Link to="/attack-lab" className="soc-btn soc-btn-primary text-xs py-1 px-2.5 no-underline">
                {t('Test in Attack Lab', 'Thử trong Phòng tấn công')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <SkeletonCards count={6} />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <section className="xl:col-span-7 space-y-3" aria-labelledby="server-defenses-heading">
            <div className="flex items-center justify-between">
              <h2 id="server-defenses-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {t(
                  'Server-Validated Defense Endpoints (6 Isolated Mechanisms)',
                  '6 cơ chế phòng thủ phía Server (chạy cô lập từng cơ chế)',
                )}
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                {t('Select a mechanism to probe', 'Chọn 1 cơ chế để kiểm thử')}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {serverMechanisms.map((mech) => {
                const selected = activeSpec?.id === mech.id;
                const vi = MECH_VI[mech.id];
                return (
                  <button
                    key={mech.id}
                    type="button"
                    onClick={() => setSelectedId(mech.id)}
                    aria-pressed={selected}
                    className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {lang === 'vi' && vi ? vi.name : mech.name}
                      </span>
                      <ClassificationBadge classification={mech.classification} />
                    </div>
                    <p className="mt-2 font-mono-tabular text-xs text-[var(--accent)] break-all">
                      POST {mech.endpoint}
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      {lang === 'vi' && vi ? vi.summary : mech.summary}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-xs">
                      <span className="text-[var(--text-muted)]">
                        {lang === 'vi' && vi ? vi.layer : mech.enforcementLayer}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="xl:col-span-5 soc-panel p-5 space-y-4 h-fit" aria-labelledby="probe-runner-heading">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="probe-runner-heading" className="text-base font-semibold text-[var(--text-primary)]">
                  {t('Interactive Test Runner', 'Bảng chạy thử tương tác')}
                </h2>
                {activeSpec && <ClassificationBadge classification={activeSpec.classification} />}
              </div>
              {activeSpec && (
                <>
                  <p className="font-mono-tabular text-xs text-[var(--text-muted)] break-all">
                    {t('Target:', 'Mục tiêu:')} POST {activeSpec.endpoint}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    <strong className="text-[var(--text-primary)]">
                      {t('Known limitation:', 'Giới hạn cần lưu ý:')}
                    </strong>{' '}
                    {lang === 'vi' && MECH_VI[activeSpec.id]
                      ? MECH_VI[activeSpec.id].limitations
                      : activeSpec.limitations}
                  </p>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="probe-from" className="soc-label">
                  {t('Source Account', 'Tài khoản nguồn')}
                </label>
                <select
                  id="probe-from"
                  className="soc-input font-mono-tabular"
                  value={fromAccount}
                  onChange={(e) => setFromAccount(e.target.value)}
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.accountNumber}>
                      {acc.accountNumber} ({formatCurrency(acc.balance, acc.currency)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="probe-to" className="soc-label">
                  {t('Recipient Account', 'Tài khoản nhận')}
                </label>
                <select
                  id="probe-to"
                  className="soc-input font-mono-tabular"
                  value={toAccount}
                  onChange={(e) => setToAccount(e.target.value)}
                >
                  {directory.map((entry) => (
                    <option key={entry.accountNumber} value={entry.accountNumber}>
                      {entry.accountNumber} ({entry.ownerUsername})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="probe-amount" className="soc-label">
                {t('Probe Amount (USD)', 'Số tiền thử nghiệm (USD)')}
              </label>
              <input
                id="probe-amount"
                type="number"
                min="0.01"
                step="0.01"
                className="soc-input font-mono-tabular"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            {activeSpec && (
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('Execute directly against', 'Gửi thử trực tiếp tới')}{' '}
                  <span className="font-mono-tabular">{activeSpec.endpoint}</span>
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={runningScenario !== null || !fromAccount || !toAccount}
                    onClick={() => void runProbe('valid')}
                    className="soc-btn soc-btn-primary text-xs"
                  >
                    <Play size={16} weight="regular" />
                    <span>
                      {runningScenario === 'valid'
                        ? t('Running...', 'Đang chạy...')
                        : activeSpec.id === 'DOUBLE_SUBMIT_NAIVE'
                          ? t('Run Valid Naive Token', 'Chạy Naive Token hợp lệ')
                          : activeSpec.id === 'DOUBLE_SUBMIT_SIGNED'
                            ? t('Run Valid Signed HMAC', 'Chạy Signed HMAC hợp lệ')
                            : t('Run Valid Request', 'Chạy Request hợp lệ')}
                    </span>
                  </button>

                  {(activeSpec.id === 'SYNCHRONIZER_TOKEN' ||
                    activeSpec.id === 'DOUBLE_SUBMIT_NAIVE' ||
                    activeSpec.id === 'DOUBLE_SUBMIT_SIGNED') && (
                    <>
                      <button
                        type="button"
                        disabled={runningScenario !== null || !fromAccount || !toAccount}
                        onClick={() => void runProbe('missing-token')}
                        className="soc-btn soc-btn-secondary text-xs"
                      >
                        <ShieldSlash size={16} weight="regular" />
                        <span>
                          {runningScenario === 'missing-token'
                            ? t('Running...', 'Đang chạy...')
                            : t('Run Missing Token', 'Thử thiếu Token')}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={runningScenario !== null || !fromAccount || !toAccount}
                        onClick={() => void runProbe('invalid-token')}
                        className="soc-btn soc-btn-danger text-xs"
                      >
                        <Warning size={16} weight="regular" />
                        <span>
                          {runningScenario === 'invalid-token'
                            ? t('Running...', 'Đang chạy...')
                            : t('Run Invalid Token', 'Thử sai Token')}
                        </span>
                      </button>
                    </>
                  )}

                  {activeSpec.id === 'DOUBLE_SUBMIT_NAIVE' && (
                    <button
                      type="button"
                      disabled={runningScenario !== null || !fromAccount || !toAccount}
                      onClick={() => void runProbe('naive-fixation')}
                      className="soc-btn soc-btn-danger text-xs"
                    >
                      <Key size={16} weight="regular" />
                      <span>
                        {runningScenario === 'naive-fixation'
                          ? t('Running...', 'Đang chạy...')
                          : t('Simulate Cookie Fixation Bypass', 'Mô phỏng vượt rào Cookie Fixation')}
                      </span>
                    </button>
                  )}

                  {activeSpec.id === 'DOUBLE_SUBMIT_SIGNED' && (
                    <button
                      type="button"
                      disabled={runningScenario !== null || !fromAccount || !toAccount}
                      onClick={() => void runProbe('signed-fixation')}
                      className="soc-btn soc-btn-danger text-xs"
                    >
                      <Key size={16} weight="regular" />
                      <span>
                        {runningScenario === 'signed-fixation'
                          ? t('Running...', 'Đang chạy...')
                          : t('Test Forged Pair (HMAC Reject)', 'Thử cặp giả mạo (HMAC chặn)')}
                      </span>
                    </button>
                  )}

                  {(activeSpec.id === 'ORIGIN_VALIDATION' ||
                    activeSpec.id === 'REFERER_VALIDATION' ||
                    activeSpec.id === 'FETCH_METADATA') && (
                    <Link
                      to={`/attack-lab?targetMode=${encodeURIComponent(activeSpec.id)}`}
                      className="soc-btn soc-btn-secondary text-xs no-underline"
                    >
                      <ArrowSquareOut size={16} weight="regular" />
                      <span>
                        {t('Test Cross-Site from 127.0.0.1:5174', 'Thử xuyên trang từ 127.0.0.1:5174')}
                      </span>
                    </Link>
                  )}
                </div>

                {(activeSpec.id === 'ORIGIN_VALIDATION' ||
                  activeSpec.id === 'REFERER_VALIDATION' ||
                  activeSpec.id === 'FETCH_METADATA') && (
                  <p className="text-xs text-[var(--text-muted)]">
                    {t(
                      'Browsers treat Origin and Sec-Fetch-Site as forbidden headers that same-origin JavaScript cannot forge. Use the cross-site launcher (127.0.0.1:5174) or Postman to test untrusted, null, and stripped headers.',
                      'Trình duyệt khóa header Origin và Sec-Fetch-Site không cho JS cùng nguồn giả mạo. Hãy dùng trang tấn công 127.0.0.1:5174 hoặc Postman để kiểm thử nguồn lạ, null hoặc thiếu header.',
                    )}
                  </p>
                )}

                {lastTokenMeta && (
                  <div className="soc-elevated p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">
                        {t('Issued Double-Submit Cookie', 'Cookie Double-Submit đã cấp')}
                      </span>
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {lastTokenMeta.cookieName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">{t('Echo Header', 'Header đối chiếu')}</span>
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {lastTokenMeta.headerName}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {probeLogs.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    {t('Latest Probe Result', 'Kết quả thử nghiệm gần nhất')}
                  </h3>
                  <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                    {probeLogs[0].result.durationMs} ms
                  </span>
                </div>
                {probeLogs[0].result.ok ? (
                  <div className="rounded-md border border-[var(--sem-allowed-border)] bg-[var(--sem-allowed-bg)] p-3 text-xs space-y-1">
                    <div className="flex items-center gap-2 text-[var(--sem-allowed-fg)] font-semibold">
                      <CheckCircle size={16} weight="regular" />
                      <span className="font-mono-tabular">HTTP {probeLogs[0].result.status} ALLOWED</span>
                    </div>
                    <div className="font-mono-tabular text-[var(--text-primary)] space-y-0.5">
                      <div>
                        {t('Scenario:', 'Kịch bản:')} {probeLogs[0].scenario}
                      </div>
                      {probeLogs[0].result.data?.transactionId !== undefined && (
                        <div>
                          {t('Transaction ID:', 'Mã giao dịch:')} #{String(probeLogs[0].result.data.transactionId)}
                        </div>
                      )}
                      {probeLogs[0].result.data?.fromBalanceAfter !== undefined && (
                        <div>
                          {t('Balance After:', 'Số dư sau:')}{' '}
                          {formatCurrency(probeLogs[0].result.data.fromBalanceAfter as number)}
                        </div>
                      )}
                      {probeLogs[0].result.data?.securityEventId !== undefined && (
                        <div>
                          {t('Security Event ID:', 'Mã Security Event:')} #{String(probeLogs[0].result.data.securityEventId)}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <ErrorBanner
                    status={probeLogs[0].result.status}
                    reasonCode={probeLogs[0].result.error?.reasonCode ?? `HTTP_${probeLogs[0].result.status}`}
                    message={
                      probeLogs[0].result.error?.message ??
                      probeLogs[0].result.rawText ??
                      t('Request rejected by server defense filter.', 'Request bị bộ lọc phòng thủ phía server từ chối.')
                    }
                    correlationId={probeLogs[0].result.error?.correlationId}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      )}

      <section className="soc-panel overflow-hidden" aria-labelledby="probe-history-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="probe-history-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            {t('Interactive Probe Log (Current Session)', 'Nhật ký thử nghiệm (phiên hiện tại)')}
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {probeLogs.length} {t('executed', 'lượt chạy')}
          </span>
        </div>

        {probeLogs.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={t('No probes executed in this tab yet', 'Chưa có lượt thử nghiệm nào trong tab này')}
              description={t(
                'Select any of the 6 server-validated defenses above and run a valid, missing-token, invalid-token, or double-submit probe to verify live HTTP status codes and reason codes.',
                'Chọn 1 trong 6 cơ chế phòng thủ phía trên và bấm chạy thử hợp lệ, thiếu token, sai token hoặc vượt rào Double Submit để xem mã HTTP và mã lý do.',
              )}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>{t('Mechanism', 'Cơ chế')}</th>
                  <th>{t('Scenario', 'Kịch bản')}</th>
                  <th>{t('HTTP Status', 'Mã HTTP')}</th>
                  <th>{t('Decision', 'Quyết định')}</th>
                  <th>{t('Reason Code', 'Mã lý do')}</th>
                  <th>{t('Latency', 'Độ trễ')}</th>
                </tr>
              </thead>
              <tbody>
                {probeLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                      {entry.mechanismId}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {entry.scenario}
                    </td>
                    <td>
                      <HttpStatusBadge status={entry.result.status} />
                    </td>
                    <td>
                      <DecisionBadge decision={entry.result.ok ? 'ALLOWED' : 'REJECTED'} />
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                      {entry.result.ok
                        ? 'VALID'
                        : entry.result.error?.reasonCode ?? `HTTP_${entry.result.status}`}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {entry.result.durationMs} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

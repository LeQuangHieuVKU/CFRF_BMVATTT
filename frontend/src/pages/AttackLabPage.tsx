import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowSquareOut,
  ArrowsClockwise,
  CheckCircle,
  Code,
  Crosshair,
  Scales,
  Warning,
} from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import type {
  AccountDto,
  AttackVector,
  DirectoryEntryDto,
  SimulationDto,
} from '../types/api';
import {
  Badge,
  DecisionBadge,
  EmptyState,
  ErrorBanner,
  HttpStatusBadge,
  PageHeader,
  SkeletonRows,
} from '../components/UiPrimitives';
import { formatCurrency, formatTimestamp } from '../utils/format';

interface TargetModeOption {
  mode: string;
  labelEn: string;
  labelVi: string;
  postPath: string;
  getPath?: string;
  tone: 'danger' | 'allowed' | 'warn' | 'muted';
}

const TARGET_MODES: TargetModeOption[] = [
  {
    mode: 'VULNERABLE',
    labelEn: 'Vulnerable Lab (Chain 1 — No CSRF)',
    labelVi: 'Phòng Lỗ hổng (Chain 1 — Không có CSRF)',
    postPath: '/api/lab/vulnerable/transfer',
    getPath: '/api/lab/vulnerable/transfer-get',
    tone: 'danger',
  },
  {
    mode: 'PRODUCTION_LAYERED',
    labelEn: 'Production Banking (Chain 4 — Layered Defense)',
    labelVi: 'Ngân hàng Production (Chain 4 — Phòng thủ đa lớp)',
    postPath: '/api/bank/transfers',
    getPath: '/api/bank/transfers',
    tone: 'allowed',
  },
  {
    mode: 'SYNCHRONIZER_TOKEN',
    labelEn: 'Synchronizer Token (Chain 2)',
    labelVi: 'Synchronizer Token (Chain 2)',
    postPath: '/api/lab/protected/synchronizer/transfer',
    tone: 'allowed',
  },
  {
    mode: 'DOUBLE_SUBMIT_NAIVE',
    labelEn: 'Naive Double Submit Cookie (Chain 3 — Research)',
    labelVi: 'Double Submit đơn giản (Chain 3 — Nghiên cứu)',
    postPath: '/api/lab/protected/double-submit-naive/transfer',
    tone: 'muted',
  },
  {
    mode: 'DOUBLE_SUBMIT_SIGNED',
    labelEn: 'Signed Double Submit HMAC (Chain 3)',
    labelVi: 'Double Submit ký HMAC (Chain 3)',
    postPath: '/api/lab/protected/double-submit-signed/transfer',
    tone: 'allowed',
  },
  {
    mode: 'ORIGIN_VALIDATION',
    labelEn: 'Origin Validation (Chain 3)',
    labelVi: 'Kiểm tra Origin (Chain 3)',
    postPath: '/api/lab/protected/origin/transfer',
    tone: 'warn',
  },
  {
    mode: 'REFERER_VALIDATION',
    labelEn: 'Referer Validation (Chain 3 — Research)',
    labelVi: 'Kiểm tra Referer (Chain 3 — Nghiên cứu)',
    postPath: '/api/lab/protected/referer/transfer',
    tone: 'muted',
  },
  {
    mode: 'FETCH_METADATA',
    labelEn: 'Fetch Metadata Sec-Fetch-Site (Chain 3)',
    labelVi: 'Fetch Metadata Sec-Fetch-Site (Chain 3)',
    postPath: '/api/lab/protected/fetch-metadata/transfer',
    tone: 'warn',
  },
];

const VECTORS: {
  id: AttackVector;
  labelEn: string;
  labelVi: string;
  preflightEn: string;
  preflightVi: string;
  noteEn: string;
  noteVi: string;
}[] = [
  {
    id: 'form-post',
    labelEn: 'HTML <form> POST',
    labelVi: 'HTML <form> POST',
    preflightEn: 'No CORS preflight',
    preflightVi: 'Không gửi CORS preflight',
    noteEn: 'Classic browser navigation POST; sends cookies under SameSite=None.',
    noteVi: 'Kỹ thuật submit form cổ điển; gửi kèm cookie khi SameSite=None.',
  },
  {
    id: 'get-nav',
    labelEn: 'Top-Level GET Navigation',
    labelVi: 'Chuyển hướng GET cấp cao nhất',
    preflightEn: 'No CORS preflight',
    preflightVi: 'Không gửi CORS preflight',
    noteEn: 'Demonstrates SameSite=Lax still attaching JSESSIONID on cross-site GET.',
    noteVi: 'Chứng minh SameSite=Lax vẫn gửi kèm JSESSIONID cho lệnh GET xuyên trang.',
  },
  {
    id: 'fetch-simple',
    labelEn: 'Simple fetch() POST',
    labelVi: 'Simple fetch() POST',
    preflightEn: 'No CORS preflight',
    preflightVi: 'Không gửi CORS preflight',
    noteEn: 'CORS-safelisted form-urlencoded POST reaches server even though JS cannot read response.',
    noteVi: 'Request đơn giản vẫn chạm tới server và đổi dữ liệu dù JS bị CORS chặn đọc response.',
  },
  {
    id: 'fetch-preflight',
    labelEn: 'Preflighted JSON fetch()',
    labelVi: 'JSON fetch() có Preflight',
    preflightEn: 'Triggers OPTIONS preflight',
    preflightVi: 'Kích hoạt CORS OPTIONS preflight',
    noteEn: 'Browser aborts cross-origin JSON + custom header request before execution.',
    noteVi: 'Trình duyệt tự hủy request JSON kèm custom header xuyên nguồn trước khi thực thi.',
  },
];

const ATTACKER_ORIGIN = 'http://127.0.0.1:5174';

export function AttackLabPage() {
  const { user } = useAuth();
  const { lang, t } = useI18n();
  const [searchParams] = useSearchParams();

  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [directory, setDirectory] = useState<DirectoryEntryDto[]>([]);
  const [simulations, setSimulations] = useState<SimulationDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  const initialMode = searchParams.get('targetMode') || 'VULNERABLE';
  const [victimAccount, setVictimAccount] = useState<string>('');
  const [targetAccount, setTargetAccount] = useState<string>('');
  const [amount, setAmount] = useState<string>('250.00');
  const [targetMode, setTargetMode] = useState<string>(
    TARGET_MODES.some((tOpt) => tOpt.mode === initialMode) ? initialMode : 'VULNERABLE',
  );
  const [vector, setVector] = useState<AttackVector>('form-post');
  const [contentType, setContentType] = useState<string>('application/x-www-form-urlencoded');
  const [noReferrer, setNoReferrer] = useState<boolean>(false);
  const [autoRun, setAutoRun] = useState<boolean>(false);

  const [launching, setLaunching] = useState<boolean>(false);
  const [evaluatingId, setEvaluatingId] = useState<number | null>(null);
  const [activeSimulation, setActiveSimulation] = useState<SimulationDto | null>(null);
  const [lastLaunchUrl, setLastLaunchUrl] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [accs, dir, sims] = await Promise.all([
        apiRequest<AccountDto[]>('/api/bank/accounts'),
        apiRequest<DirectoryEntryDto[]>('/api/bank/accounts/directory'),
        apiRequest<SimulationDto[]>('/api/simulations'),
      ]);
      setAccounts(accs);
      setDirectory(dir);
      setSimulations(sims);

      if (accs.length > 0) {
        setVictimAccount((prev) =>
          accs.some((a) => a.accountNumber === prev) ? prev : accs[0].accountNumber,
        );
      }
      if (dir.length > 0) {
        setTargetAccount((prev) => {
          if (prev && dir.some((d) => d.accountNumber === prev)) return prev;
          const mallory = dir.find((d) => d.ownerUsername === 'mallory');
          const other = dir.find((d) => d.ownerUsername !== user.username);
          return (mallory ?? other ?? dir[0]).accountNumber;
        });
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to load Attack Lab data.' }),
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
        const [accs, dir, sims] = await Promise.all([
          apiRequest<AccountDto[]>('/api/bank/accounts'),
          apiRequest<DirectoryEntryDto[]>('/api/bank/accounts/directory'),
          apiRequest<SimulationDto[]>('/api/simulations'),
        ]);
        if (cancelled) return;
        setAccounts(accs);
        setDirectory(dir);
        setSimulations(sims);
        setError(null);
        if (accs.length > 0) {
          setVictimAccount((prev) =>
            accs.some((a) => a.accountNumber === prev) ? prev : accs[0].accountNumber,
          );
        }
        if (dir.length > 0) {
          setTargetAccount((prev) => {
            if (prev && dir.some((d) => d.accountNumber === prev)) return prev;
            const mallory = dir.find((d) => d.ownerUsername === 'mallory');
            const other = dir.find((d) => d.ownerUsername !== user.username);
            return (mallory ?? other ?? dir[0]).accountNumber;
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load Attack Lab data.' }),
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

  const selectedModeObj =
    TARGET_MODES.find((opt) => opt.mode === targetMode) ?? TARGET_MODES[0];

  const resolvedEndpointPath =
    vector === 'get-nav' && selectedModeObj.getPath
      ? selectedModeObj.getPath
      : selectedModeObj.postPath;

  const targetFullUrl = `${window.location.origin}${resolvedEndpointPath}`;

  const attackerLaunchUrl = useMemo(() => {
    const qs = new URLSearchParams({
      vector,
      targetUrl: targetFullUrl,
      fromAccountNumber: victimAccount || 'ACC-ALICE-001',
      toAccountNumber: targetAccount || 'ACC-MALLORY-001',
      amount: amount || '250.00',
      noReferrer: String(noReferrer),
      contentType,
      autoRun: String(autoRun),
      returnOrigin: window.location.origin,
      lang,
    });
    return `${ATTACKER_ORIGIN}/?${qs.toString()}`;
  }, [vector, targetFullUrl, victimAccount, targetAccount, amount, noReferrer, contentType, autoRun, lang]);

  const payloadPreview = useMemo(() => {
    const from = victimAccount || 'ACC-ALICE-001';
    const to = targetAccount || 'ACC-MALLORY-001';
    const amt = amount || '250.00';
    const metaTag = noReferrer
      ? `<meta name="referrer" content="no-referrer" />\n`
      : '';

    if (vector === 'form-post') {
      return `${metaTag}<!-- Hosted on ${ATTACKER_ORIGIN} (cross-site) -->
<form method="POST" action="${targetFullUrl}" enctype="${contentType}">
  <input type="hidden" name="fromAccountNumber" value="${from}" />
  <input type="hidden" name="toAccountNumber" value="${to}" />
  <input type="hidden" name="amount" value="${amt}" />
  <input type="hidden" name="note" value="Simulated cross-site HTML form CSRF" />
</form>
<script>document.forms[0].submit();</script>`;
    }

    if (vector === 'get-nav') {
      const qs = new URLSearchParams({
        fromAccountNumber: from,
        toAccountNumber: to,
        amount: amt,
        note: 'Simulated cross-site top-level GET CSRF',
      }).toString();
      return `${metaTag}// Hosted on ${ATTACKER_ORIGIN} (top-level GET navigation)
window.location.assign(
  "${targetFullUrl}?${qs}"
);`;
    }

    if (vector === 'fetch-simple') {
      return `${metaTag}// Hosted on ${ATTACKER_ORIGIN} (CORS-safelisted simple request: NO OPTIONS preflight)
fetch("${targetFullUrl}", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    fromAccountNumber: "${from}",
    toAccountNumber: "${to}",
    amount: "${amt}",
    note: "Simulated CORS-safelisted simple fetch() CSRF"
  })
});`;
    }

    return `${metaTag}// Hosted on ${ATTACKER_ORIGIN} (Non-simple request: triggers CORS OPTIONS preflight)
fetch("${targetFullUrl}", {
  method: "POST",
  credentials: "include",
  headers: {
    "Content-Type": "application/json",
    "X-Attack-Trigger": "preflight-test"
  },
  body: JSON.stringify({
    fromAccountNumber: "${from}",
    toAccountNumber: "${to}",
    amount: "${amt}",
    note: "Simulated preflighted JSON fetch() request"
  })
});`;
  }, [vector, targetFullUrl, victimAccount, targetAccount, amount, contentType, noReferrer]);

  const handleLaunchAttack = async () => {
    setError(null);
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(
        new ApiError({
          status: 400,
          reasonCode: 'INVALID_TRANSFER_REQUEST',
          message: t('Enter an attack amount greater than 0.00.', 'Nhập số tiền tấn công lớn hơn 0.00.'),
        }),
      );
      return;
    }
    if (!victimAccount || !targetAccount || victimAccount === targetAccount) {
      setError(
        new ApiError({
          status: 400,
          reasonCode: 'INVALID_TRANSFER_REQUEST',
          message: t('Victim and recipient accounts must be distinct.', 'Tài khoản nạn nhân và tài khoản nhận phải khác nhau.'),
        }),
      );
      return;
    }

    setLaunching(true);
    try {
      const created = await apiRequest<SimulationDto>('/api/simulations', {
        method: 'POST',
        body: {
          victimAccountNumber: victimAccount,
          targetAccountNumber: targetAccount,
          amount: parsedAmount,
          attackVector: vector,
          targetMode,
        },
      });
      setActiveSimulation(created);
      setLastLaunchUrl(attackerLaunchUrl);
      setSimulations((prev) => [created, ...prev]);
      window.open(attackerLaunchUrl, '_blank');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: t('Failed to create attack simulation.', 'Không thể khởi tạo mô phỏng tấn công.') }),
      );
    } finally {
      setLaunching(false);
    }
  };

  const handleEvaluate = async (simId: number) => {
    setError(null);
    setEvaluatingId(simId);
    try {
      const evaluated = await apiRequest<SimulationDto>(`/api/simulations/${simId}/evaluate`, {
        method: 'POST',
      });
      setActiveSimulation(evaluated);
      setSimulations((prev) => prev.map((s) => (s.id === simId ? evaluated : s)));
      const accs = await apiRequest<AccountDto[]>('/api/bank/accounts').catch(() => null);
      if (accs) setAccounts(accs);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: t('Failed to evaluate simulation result.', 'Không thể đánh giá kết quả mô phỏng.') }),
      );
    } finally {
      setEvaluatingId(null);
    }
  };

  if (!user) {
    return (
      <div>
        <PageHeader
          title={t('Attack Lab', 'Phòng Tấn Công Xuyên Trang')}
          description={t(
            'Configure cross-site browser attack payloads launched from isolated origin 127.0.0.1:5174 and evaluate balance deltas.',
            'Cấu hình payload tấn công xuyên trang từ nguồn tách biệt 127.0.0.1:5174 và đánh giá chênh lệch số dư thực tế.',
          )}
        />
        <EmptyState
          title={t('Authentication required', 'Yêu cầu đăng nhập')}
          description={t(
            'Sign in as a victim account (such as alice) in Banking Simulation so your browser holds an active JSESSIONID cookie before launching a cross-site simulation.',
            'Hãy đăng nhập tài khoản nạn nhân (ví dụ alice / Password123!) tại Ngân hàng mô phỏng để trình duyệt có cookie JSESSIONID trước khi phóng tấn công xuyên trang.',
          )}
          icon={<Crosshair size={18} weight="regular" />}
          action={
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              {t('Sign in at Banking Simulation', 'Đăng nhập tại Ngân hàng mô phỏng')}
            </Link>
          }
        />
      </div>
    );
  }

  const activeVectorObj = VECTORS.find((v) => v.id === vector);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Cross-Site Attack Lab', 'Phòng Tấn Công Xuyên Trang (Attack Lab)')}
        description={t(
          'Launch authentic cross-site requests from http://127.0.0.1:5174 against http://localhost:5173 and evaluate database balance deltas.',
          'Phóng request xuyên trang thật từ http://127.0.0.1:5174 nhắm vào http://localhost:5173 và kiểm chứng biến động số dư trong cơ sở dữ liệu.',
        )}
        actions={
          <button
            type="button"
            onClick={() => void loadData()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>{t('Refresh', 'Làm mới')}</span>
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

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-6 soc-panel p-5 space-y-4" aria-labelledby="configurator-heading">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h2 id="configurator-heading" className="text-base font-semibold text-[var(--text-primary)]">
              {t('Attack Scenario Configurator', 'Cấu hình kịch bản tấn công')}
            </h2>
            <Badge tone="danger" mono>
              127.0.0.1:5174 -&gt; localhost:5173
            </Badge>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {t('Quick Demo Presets (1-click fill)', 'Kịch bản Demo nhanh (chọn 1 click)')}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTargetMode('VULNERABLE');
                  setVector('get-nav');
                  setAmount('250.00');
                  setNoReferrer(false);
                  setAutoRun(true);
                }}
                className="soc-btn soc-btn-secondary text-xs"
              >
                {t(
                  '1. Exploited under SameSite=Lax (Unsafe GET)',
                  '1. Bị hack dưới SameSite=Lax (Unsafe GET)',
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetMode('PRODUCTION_LAYERED');
                  setVector('form-post');
                  setContentType('application/x-www-form-urlencoded');
                  setAmount('500.00');
                  setNoReferrer(false);
                  setAutoRun(true);
                }}
                className="soc-btn soc-btn-secondary text-xs"
              >
                {t(
                  '2. Blocked by Production Defense (HTML Form)',
                  '2. Bị chặn bởi Production (HTML Form)',
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetMode('PRODUCTION_LAYERED');
                  setVector('fetch-preflight');
                  setAmount('500.00');
                  setNoReferrer(false);
                  setAutoRun(true);
                }}
                className="soc-btn soc-btn-secondary text-xs"
              >
                {t(
                  '3. Blocked by CORS Preflight (JSON fetch)',
                  '3. Bị CORS Preflight chặn (JSON fetch)',
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sim-victim" className="soc-label">
                {t('Victim Account', 'Tài khoản nạn nhân')}
              </label>
              <select
                id="sim-victim"
                className="soc-input font-mono-tabular"
                value={victimAccount}
                onChange={(e) => setVictimAccount(e.target.value)}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.accountNumber}>
                    {acc.accountNumber} ({formatCurrency(acc.balance, acc.currency)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sim-target" className="soc-label">
                {t('Recipient Account', 'Tài khoản nhận (Hacker)')}
              </label>
              <select
                id="sim-target"
                className="soc-input font-mono-tabular"
                value={targetAccount}
                onChange={(e) => setTargetAccount(e.target.value)}
              >
                {directory.map((entry) => (
                  <option key={entry.accountNumber} value={entry.accountNumber}>
                    {entry.accountNumber} ({entry.ownerUsername})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sim-amount" className="soc-label">
                {t('Forged Transfer Amount (USD)', 'Số tiền giả mạo (USD)')}
              </label>
              <input
                id="sim-amount"
                type="number"
                min="0.01"
                step="0.01"
                className="soc-input font-mono-tabular"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="sim-mode" className="soc-label">
                {t('Target Endpoint / Defense Mode', 'Endpoint mục tiêu / Cơ chế phòng thủ')}
              </label>
              <select
                id="sim-mode"
                className="soc-input"
                value={targetMode}
                onChange={(e) => setTargetMode(e.target.value)}
              >
                {TARGET_MODES.map((opt) => (
                  <option key={opt.mode} value={opt.mode}>
                    {t(opt.labelEn, opt.labelVi)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="space-y-2 border-0 p-0 m-0">
            <legend className="soc-label">{t('Browser Attack Vector', 'Vector tấn công trình duyệt')}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {VECTORS.map((v) => {
                const selected = vector === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setVector(v.id)}
                    className={`rounded-md border p-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {t(v.labelEn, v.labelVi)}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                        {v.id}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{t(v.noteEn, v.noteVi)}</p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {vector === 'form-post' && (
            <div>
              <label htmlFor="sim-enctype" className="soc-label">
                {t('Form Content-Type (enctype)', 'Định dạng Form Content-Type (enctype)')}
              </label>
              <select
                id="sim-enctype"
                className="soc-input font-mono-tabular"
                value={contentType}
                onChange={(e) => setContentType(e.target.value)}
              >
                <option value="application/x-www-form-urlencoded">application/x-www-form-urlencoded</option>
                <option value="multipart/form-data">multipart/form-data</option>
                <option value="text/plain">text/plain</option>
              </select>
            </div>
          )}

          <div className="flex flex-col gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
            <label htmlFor="sim-no-referrer" className="flex items-start gap-2.5 cursor-pointer">
              <input
                id="sim-no-referrer"
                type="checkbox"
                checked={noReferrer}
                onChange={(e) => setNoReferrer(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[var(--text-primary)]">
                  {t('Suppress Referer header (noReferrer=true)', 'Ẩn header Referer (noReferrer=true)')}
                </strong>
                <span className="block text-[var(--text-muted)]">
                  {t(
                    'Injects <meta name="referrer" content="no-referrer"> on 127.0.0.1:5174 to test TC13 Referer validation and missing-Referer bypass.',
                    'Chèn <meta name="referrer" content="no-referrer"> trên 127.0.0.1:5174 để kiểm thử TC13 và lỗi thiếu Referer.',
                  )}
                </span>
              </span>
            </label>

            <label htmlFor="sim-autorun" className="flex items-start gap-2.5 cursor-pointer">
              <input
                id="sim-autorun"
                type="checkbox"
                checked={autoRun}
                onChange={(e) => setAutoRun(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[var(--text-primary)]">
                  {t('Auto-execute on attacker page load (autoRun=true)', 'Tự động thực thi khi mở trang hacker (autoRun=true)')}
                </strong>
                <span className="block text-[var(--text-muted)]">
                  {t(
                    'Leave unchecked to review loaded parameters on the attacker page before clicking Execute.',
                    'Bỏ chọn nếu muốn xem trước tham số trên trang hacker rồi tự bấm nút Execute.',
                  )}
                </span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={launching || accounts.length === 0}
              onClick={() => void handleLaunchAttack()}
              className="soc-btn soc-btn-danger"
            >
              <ArrowSquareOut size={16} weight="regular" />
              <span>
                {launching
                  ? t('Creating Simulation...', 'Đang tạo mô phỏng...')
                  : t('Launch Cross-Site Attack (127.0.0.1:5174)', 'Phóng tấn công xuyên trang (127.0.0.1:5174)')}
              </span>
            </button>

            {activeSimulation && (
              <button
                type="button"
                disabled={evaluatingId === activeSimulation.id}
                onClick={() => void handleEvaluate(activeSimulation.id)}
                className="soc-btn soc-btn-primary"
              >
                <Scales size={16} weight="regular" />
                <span>
                  {evaluatingId === activeSimulation.id
                    ? t('Evaluating...', 'Đang đánh giá...')
                    : t(`Evaluate Result (#${activeSimulation.id})`, `Đánh giá kết quả (#${activeSimulation.id})`)}
                </span>
              </button>
            )}
          </div>

          {lastLaunchUrl && (
            <div className="text-xs text-[var(--text-muted)]">
              {t('Popup blocked? Open manually:', 'Bị chặn popup? Mở thủ công:')}{' '}
              <a
                href={lastLaunchUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono-tabular text-[var(--accent)] break-all hover:underline"
              >
                {lastLaunchUrl}
              </a>
            </div>
          )}
        </section>

        <section className="xl:col-span-6 space-y-4" aria-labelledby="preview-heading">
          <div className="soc-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <Code size={18} weight="regular" className="text-[var(--accent)]" />
                <h2 id="preview-heading" className="text-base font-semibold text-[var(--text-primary)]">
                  {t('Live Generated Payload Preview', 'Xem trước mã Payload tấn công')}
                </h2>
              </div>
              <Badge tone={selectedModeObj.tone} mono>
                {targetMode}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="soc-elevated p-2.5">
                <div className="text-[var(--text-muted)]">{t('Target URL', 'URL mục tiêu')}</div>
                <div className="font-mono-tabular text-[var(--text-primary)] break-all mt-0.5">
                  {targetFullUrl}
                </div>
              </div>
              <div className="soc-elevated p-2.5">
                <div className="text-[var(--text-muted)]">CORS Preflight</div>
                <div className="font-mono-tabular text-[var(--text-primary)] mt-0.5">
                  {activeVectorObj ? t(activeVectorObj.preflightEn, activeVectorObj.preflightVi) : '—'}
                </div>
              </div>
            </div>

            <pre className="soc-elevated font-mono-tabular overflow-x-auto p-3.5 text-xs leading-relaxed text-[var(--text-primary)] m-0">
              <code>{payloadPreview}</code>
            </pre>
          </div>

          {activeSimulation && (
            <div className="soc-panel p-5 space-y-3" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t(`Simulation #${activeSimulation.id} Evaluation`, `Đánh giá Mô phỏng #${activeSimulation.id}`)}
                </h3>
                <DecisionBadge decision={activeSimulation.verdict} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="soc-elevated p-2.5">
                  <div className="text-[var(--text-muted)]">{t('Before', 'Trước tấn công')}</div>
                  <div className="font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                    {formatCurrency(activeSimulation.victimBalanceBefore)}
                  </div>
                </div>
                <div className="soc-elevated p-2.5">
                  <div className="text-[var(--text-muted)]">{t('After', 'Sau tấn công')}</div>
                  <div className="font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                    {activeSimulation.victimBalanceAfter !== null
                      ? formatCurrency(activeSimulation.victimBalanceAfter)
                      : t('Pending eval', 'Chờ đánh giá')}
                  </div>
                </div>
                <div className="soc-elevated p-2.5">
                  <div className="text-[var(--text-muted)]">{t('HTTP Status', 'Mã HTTP')}</div>
                  <div className="mt-0.5">
                    {activeSimulation.httpStatus ? (
                      <HttpStatusBadge status={activeSimulation.httpStatus} />
                    ) : (
                      <span className="font-mono-tabular text-[var(--text-muted)]">—</span>
                    )}
                  </div>
                </div>
                <div className="soc-elevated p-2.5">
                  <div className="text-[var(--text-muted)]">{t('Reason Code', 'Mã lý do')}</div>
                  <div className="font-mono-tabular text-[var(--text-primary)] mt-0.5 truncate">
                    {activeSimulation.reasonCode ?? '—'}
                  </div>
                </div>
              </div>

              {activeSimulation.verdict === 'PENDING' ? (
                <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                  <Warning size={15} weight="regular" className="text-[var(--sem-warn-fg)] shrink-0" />
                  <span>
                    {t(
                      'Execute the attack on 127.0.0.1:5174, then click "Evaluate Result" to compare victim balance and correlate the recorded SecurityEvent.',
                      'Hãy thực thi tấn công trên tab 127.0.0.1:5174, sau đó quay lại bấm "Đánh giá kết quả" để đối chiếu số dư nạn nhân và liên kết SecurityEvent.',
                    )}
                  </span>
                </p>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                    <CheckCircle size={15} weight="regular" className="text-[var(--sem-allowed-fg)]" />
                    <span>
                      {t('Verdict persisted:', 'Đã lưu kết luận:')}{' '}
                      <strong className="font-mono-tabular text-[var(--text-primary)]">{activeSimulation.verdict}</strong>
                    </span>
                  </span>
                  {activeSimulation.securityEventId && (
                    <Link
                      to={`/inspector?eventId=${activeSimulation.securityEventId}`}
                      className="font-mono-tabular text-[var(--accent)] no-underline hover:underline"
                    >
                      {t(`Inspect Event #${activeSimulation.securityEventId}`, `Soi Event #${activeSimulation.securityEventId}`)}
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="soc-panel overflow-hidden" aria-labelledby="sim-history-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="sim-history-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            {t('Simulation History', 'Lịch sử mô phỏng tấn công')}
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {simulations.length} {t('simulations', 'lần mô phỏng')}
          </span>
        </div>

        {loading && simulations.length === 0 ? (
          <SkeletonRows rows={4} />
        ) : simulations.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={t('No attack simulations recorded yet', 'Chưa có mô phỏng tấn công nào')}
              description={t(
                'Configure a target endpoint and browser vector above, click Launch Cross-Site Attack (127.0.0.1:5174), and evaluate the balance delta.',
                'Chọn 1 nút Preset nhanh ở trên, bấm Phóng tấn công xuyên trang (127.0.0.1:5174) và bấm Đánh giá kết quả để ghi nhận.',
              )}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>{t('Timestamp', 'Thời gian')}</th>
                  <th>{t('Target Mode', 'Chế độ mục tiêu')}</th>
                  <th>Vector</th>
                  <th>{t('Accounts', 'Tài khoản')}</th>
                  <th>{t('Amount', 'Số tiền')}</th>
                  <th>{t('Balance Delta', 'Biến động số dư')}</th>
                  <th>{t('Verdict', 'Kết quả')}</th>
                  <th>{t('Event / Reason', 'Sự kiện / Lý do')}</th>
                  <th>{t('Action', 'Thao tác')}</th>
                </tr>
              </thead>
              <tbody>
                {simulations.map((sim) => (
                  <tr key={sim.id}>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">#{sim.id}</td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {formatTimestamp(sim.createdAt)}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-primary)]">{sim.targetMode}</td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">{sim.attackVector}</td>
                    <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                      {sim.victimAccountNumber} -&gt; {sim.targetAccountNumber}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                      {formatCurrency(sim.amount)}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                      {formatCurrency(sim.victimBalanceBefore)} -&gt;{' '}
                      {sim.victimBalanceAfter !== null ? formatCurrency(sim.victimBalanceAfter) : '—'}
                    </td>
                    <td>
                      <DecisionBadge decision={sim.verdict} />
                    </td>
                    <td className="font-mono-tabular text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sim.httpStatus && <HttpStatusBadge status={sim.httpStatus} />}
                        <span className="text-[var(--text-muted)]">{sim.reasonCode ?? '—'}</span>
                        {sim.securityEventId && (
                          <Link
                            to={`/inspector?eventId=${sim.securityEventId}`}
                            className="text-[var(--accent)] no-underline hover:underline"
                          >
                            #{sim.securityEventId}
                          </Link>
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        disabled={evaluatingId === sim.id}
                        onClick={() => void handleEvaluate(sim.id)}
                        className="soc-btn soc-btn-secondary py-1 px-2.5 text-xs"
                      >
                        {evaluatingId === sim.id
                          ? t('Evaluating...', 'Đang đánh giá...')
                          : sim.verdict === 'PENDING'
                            ? t('Evaluate Result', 'Đánh giá')
                            : t('Re-evaluate', 'Đánh giá lại')}
                      </button>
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

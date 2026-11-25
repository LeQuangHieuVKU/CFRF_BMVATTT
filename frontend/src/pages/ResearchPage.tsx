import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  Check,
  ListChecks,
  ShieldCheck,
  Warning,
  X,
} from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useI18n } from '../context/useI18n';
import type { ResearchTopicsDto } from '../types/api';
import {
  Badge,
  ClassificationBadge,
  ErrorBanner,
  PageHeader,
  SkeletonCards,
} from '../components/UiPrimitives';

interface WalkthroughStep {
  id: string;
  tcRef: string;
  titleEn: string;
  titleVi: string;
  goalEn: string;
  goalVi: string;
  routeTo: string;
  routeLabelEn: string;
  routeLabelVi: string;
}

const WALKTHROUGH_STORAGE_KEY = 'csrf_lab_walkthrough_steps_v1';

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'step-auth-cookie',
    tcRef: 'TC05 / TC10',
    titleEn: 'Authenticate and inspect session cookie attributes',
    titleVi: 'Đăng nhập và kiểm tra thuộc tính session cookie',
    goalEn: 'Sign in as alice on localhost:5173 and confirm JSESSIONID carries HttpOnly and SameSite=Lax with zero raw token persistence.',
    goalVi: 'Đăng nhập tài khoản alice trên localhost:5173 và kiểm tra JSESSIONID có HttpOnly và SameSite=Lax, không lộ giá trị cookie thô.',
    routeTo: '/banking',
    routeLabelEn: 'Open Banking',
    routeLabelVi: 'Mở Ngân hàng',
  },
  {
    id: 'step-samesite-lax-get',
    tcRef: 'TC07 / TC08',
    titleEn: 'Demonstrate SameSite=Lax blocking POST while allowing top-level GET',
    titleVi: 'Chứng minh SameSite=Lax chặn POST nhưng vẫn cho qua GET cấp cao nhất',
    goalEn: 'Launch both form-post (401) and get-nav (200) from 127.0.0.1:5174 against Vulnerable Chain 1 under SameSite=Lax.',
    goalVi: 'Chạy thử cả form-post (401) và get-nav (200) từ 127.0.0.1:5174 đánh vào Vulnerable Chain 1 dưới SameSite=Lax.',
    routeTo: '/attack-lab',
    routeLabelEn: 'Open Attack Lab',
    routeLabelVi: 'Mở Phòng tấn công',
  },
  {
    id: 'step-cors-simple-fetch',
    tcRef: 'TC07 / TC10',
    titleEn: 'Prove CORS does not prevent simple fetch() CSRF',
    titleVi: 'Chứng minh CORS không chặn được tấn công simple fetch() CSRF',
    goalEn: 'Switch SameSite to NONE (re-login alice), run fetch-simple from 127.0.0.1:5174, and verify server state mutated even though JS could not read the response.',
    goalVi: 'Chuyển SameSite sang NONE (đăng nhập lại alice), chạy fetch-simple từ 127.0.0.1:5174 và xác nhận số dư vẫn bị trừ dù JS không đọc được response.',
    routeTo: '/attack-lab',
    routeLabelEn: 'Run Simple fetch()',
    routeLabelVi: 'Chạy Simple fetch()',
  },
  {
    id: 'step-sync-token',
    tcRef: 'TC01–TC04',
    titleEn: 'Verify Synchronizer Token Pattern (valid, missing, invalid)',
    titleVi: 'Kiểm chứng Synchronizer Token Pattern (hợp lệ, thiếu, sai token)',
    goalEn: 'Probe Chain 2 (/api/lab/protected/synchronizer/transfer) with valid, missing, and forged tokens and confirm exact 403 reasonCodes.',
    goalVi: 'Thử nghiệm Chain 2 (/api/lab/protected/synchronizer/transfer) với token hợp lệ, thiếu token và token giả để xác nhận chính xác mã lỗi 403.',
    routeTo: '/protection-lab',
    routeLabelEn: 'Open Protection Lab',
    routeLabelVi: 'Mở Phòng thủ CSRF',
  },
  {
    id: 'step-double-submit',
    tcRef: 'TC11 / TC12',
    titleEn: 'Compare Naive vs. Signed HMAC Double Submit Cookie fixation',
    titleVi: 'So sánh lỗ hổng Cookie Fixation giữa Naive và Signed HMAC Double Submit',
    goalEn: 'Run Simulate Cookie Fixation Bypass on Naive mode (200 bypass) vs. Test Forged Pair on Signed HMAC mode (403 DOUBLE_SUBMIT_SIGNATURE_INVALID).',
    goalVi: 'Chạy vượt rào Cookie Fixation trên Naive (200 vượt qua) đối chiếu với cặp giả mạo trên Signed HMAC (403 DOUBLE_SUBMIT_SIGNATURE_INVALID).',
    routeTo: '/protection-lab',
    routeLabelEn: 'Compare Double Submit',
    routeLabelVi: 'So sánh Double Submit',
  },
  {
    id: 'step-headers-fail-closed',
    tcRef: 'TC06 / TC13 / TC14',
    titleEn: 'Inspect Origin, Referer, and Sec-Fetch-Site fail-closed traces',
    titleVi: 'Soi vết chặn fail-closed của Origin, Referer và Sec-Fetch-Site',
    goalEn: 'Verify cross-site Origin (http://127.0.0.1:5174) and Sec-Fetch-Site: cross-site rejections in Request Inspector with zero raw secrets stored.',
    goalVi: 'Kiểm tra các gói tin bị chặn do Origin (127.0.0.1:5174) hoặc Sec-Fetch-Site: cross-site trong Soi gói tin HTTP mà không lưu secret thô.',
    routeTo: '/inspector',
    routeLabelEn: 'Open Inspector',
    routeLabelVi: 'Mở Soi gói tin',
  },
  {
    id: 'step-evidence-report',
    tcRef: 'TC01–TC15',
    titleEn: 'Record verification runs and export evaluation evidence',
    titleVi: 'Ghi nhận lượt kiểm thử và xuất báo cáo đánh giá học thuật',
    goalEn: 'Link real SecurityEvent IDs to TC01-TC15 and generate a Markdown, JSON, or printable PDF evaluation report.',
    goalVi: 'Gắn các SecurityEvent ID thật vào TC01–TC15 và xuất báo cáo Markdown, JSON hoặc bản in PDF.',
    routeTo: '/tests',
    routeLabelEn: 'Open Tests & Reports',
    routeLabelVi: 'Mở Kiểm thử & Báo cáo',
  },
];

function loadCompletedStepIds(): string[] {
  try {
    const raw = globalThis.localStorage.getItem(WALKTHROUGH_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function ResearchPage() {
  const { t } = useI18n();
  const [topics, setTopics] = useState<ResearchTopicsDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [completedSteps, setCompletedSteps] = useState<string[]>(loadCompletedStepIds);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiRequest<ResearchTopicsDto>('/api/research/topics');
        if (!cancelled) {
          setTopics(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load research curriculum.' }),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleWalkthroughStep = (stepId: string) => {
    setCompletedSteps((prev) => {
      const next = prev.includes(stepId)
        ? prev.filter((id) => id !== stepId)
        : [...prev, stepId];
      try {
        globalThis.localStorage.setItem(WALKTHROUGH_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const resetWalkthrough = () => {
    setCompletedSteps([]);
    try {
      globalThis.localStorage.removeItem(WALKTHROUGH_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const completedCount = WALKTHROUGH_STEPS.filter((s) => completedSteps.includes(s.id)).length;
  const completionPct = Math.round((completedCount / WALKTHROUGH_STEPS.length) * 100);

  const filteredMechanisms = (topics?.mechanisms ?? []).filter(
    (m) => classFilter === 'ALL' || m.classification === classFilter,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Research & Knowledge Center', 'Trung tâm Kiến thức & Hướng dẫn Thực hành')}
        description={t(
          'OWASP CSRF Prevention Cheat Sheet & ASVS 5.0 synthesis, 7-defense Production vs. Research evaluation, CORS vs. CSRF, and fail-closed header policies.',
          'Tổng hợp chuẩn OWASP CSRF Prevention Cheat Sheet & ASVS 5.0, lộ trình thực hành 7 bước, so sánh 7 cơ chế phòng thủ và phân tích CORS vs. CSRF.',
        )}
      />

      {error && (
        <ErrorBanner
          status={error.status}
          reasonCode={error.reasonCode}
          message={error.message}
          correlationId={error.correlationId}
        />
      )}

      {loading || !topics ? (
        <SkeletonCards count={3} />
      ) : (
        <>
          <section className="soc-panel p-5 space-y-4" aria-labelledby="overview-research-heading">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <BookOpenText size={18} weight="regular" className="text-[var(--accent)]" />
                <h2
                  id="overview-research-heading"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  {t(topics.overview.title, 'Tổng quan Lỗ hổng Cross-Site Request Forgery (CSRF)')}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone="danger" mono>
                  {topics.overview.cwe}
                </Badge>
                <Badge tone="accent">{topics.overview.owaspReference}</Badge>
              </div>
            </div>

            <p className="max-w-4xl text-sm text-[var(--text-primary)] leading-relaxed">
              {t(
                topics.overview.summary,
                'CSRF xảy ra khi trình duyệt của nạn nhân tự động đính kèm cookie xác thực (như JSESSIONID) vào một yêu cầu HTTP thay đổi trạng thái do trang web độc hại ở nguồn khác (127.0.0.1:5174) kích hoạt, khiến máy chủ thực thi lệnh trái phép dưới danh nghĩa nạn nhân.',
              )}
            </p>

            <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 list-none p-0 m-0">
              {topics.overview.keyPrinciples.map((principle, idx) => (
                <li
                  key={idx}
                  className="soc-elevated p-3 text-xs text-[var(--text-primary)] flex items-start gap-2"
                >
                  <ShieldCheck
                    size={16}
                    weight="regular"
                    className="text-[var(--sem-allowed-fg)] shrink-0 mt-0.5"
                  />
                  <span>{principle}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="soc-panel p-5 space-y-4" aria-labelledby="walkthrough-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <ListChecks size={18} weight="regular" className="text-[var(--accent)]" />
                  <h2
                    id="walkthrough-heading"
                    className="text-base font-semibold text-[var(--text-primary)]"
                  >
                    {t('Guided Laboratory Walkthrough Checklist', 'Danh sách Hướng dẫn Thực hành Lab (7 bước)')}
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {t(
                    'Track reproducible live demonstration milestones across M01-M08. Progress is stored locally in your browser.',
                    'Theo dõi từng mốc thực hành chuẩn từ M01–M08. Tiến độ được lưu tự động trên trình duyệt của bạn.',
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={completedCount === WALKTHROUGH_STEPS.length ? 'allowed' : 'accent'} mono>
                  {completedCount} / {WALKTHROUGH_STEPS.length} ({completionPct}%)
                </Badge>
                {completedCount > 0 && (
                  <button
                    type="button"
                    onClick={resetWalkthrough}
                    className="soc-btn soc-btn-secondary text-xs py-1 px-2.5"
                  >
                    <ArrowCounterClockwise size={14} weight="regular" />
                    <span>{t('Reset', 'Đặt lại')}</span>
                  </button>
                )}
              </div>
            </div>

            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
              role="progressbar"
              aria-valuenow={completionPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t('Laboratory walkthrough completion', 'Tiến độ hoàn thành bài thực hành')}
            >
              <div
                className="h-full bg-[var(--accent)] transition-all duration-200"
                style={{ width: `${completionPct}%` }}
              />
            </div>

            <ol className="space-y-2.5 list-none p-0 m-0">
              {WALKTHROUGH_STEPS.map((step, idx) => {
                const checked = completedSteps.includes(step.id);
                return (
                  <li
                    key={step.id}
                    className={`rounded-md border p-3.5 transition-colors ${
                      checked
                        ? 'border-[var(--sem-allowed-border)] bg-[var(--sem-allowed-bg)]/40'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <label
                        htmlFor={`walkthrough-${step.id}`}
                        className="flex items-start gap-3 cursor-pointer flex-1"
                      >
                        <input
                          id={`walkthrough-${step.id}`}
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleWalkthroughStep(step.id)}
                          className="mt-1 shrink-0"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular text-xs font-semibold text-[var(--text-muted)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={`text-sm font-medium ${
                                checked ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {t(step.titleEn, step.titleVi)}
                            </span>
                            <Badge tone="muted" mono>
                              {step.tcRef}
                            </Badge>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {t(step.goalEn, step.goalVi)}
                          </p>
                        </div>
                      </label>
                      <Link
                        to={step.routeTo}
                        className="soc-btn soc-btn-secondary text-xs py-1 px-2.5 shrink-0 no-underline self-start"
                      >
                        <span>{t(step.routeLabelEn, step.routeLabelVi)}</span>
                        <ArrowRight size={14} weight="regular" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="soc-panel overflow-hidden" aria-labelledby="seven-defenses-heading">
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="seven-defenses-heading"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  {t(
                    '7-Defense Research vs. Production Classification Matrix',
                    'Ma trận phân loại 7 cơ chế phòng thủ (Nghiên cứu vs. Thực tế Production)',
                  )}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {t(
                    'Explicitly separates OWASP production baselines from defense-in-depth and educational-only comparisons.',
                    'Phân tách rõ giải pháp khuyến nghị Production của OWASP, lớp phòng thủ chiều sâu và cơ chế chỉ dùng so sánh học thuật.',
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'ALL',
                  'PRODUCTION_RECOMMENDED',
                  'DEFENSE_IN_DEPTH',
                  'RESEARCH_COMPARISON_ONLY',
                ].map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setClassFilter(cls)}
                    className={`rounded-md border px-2.5 py-1 font-mono-tabular text-[11px] cursor-pointer ${
                      classFilter === cls
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredMechanisms.map((mech) => (
                <article key={mech.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{mech.name}</h3>
                      <ClassificationBadge classification={mech.classification} />
                    </div>
                    <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {mech.enforcementLayer}
                    </span>
                  </div>

                  <p className="max-w-4xl text-xs text-[var(--text-primary)] leading-relaxed">
                    {mech.howItWorks}
                  </p>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                    <div className="soc-elevated p-3 space-y-1.5">
                      <div className="font-semibold text-[var(--sem-allowed-fg)]">
                        {t('Strengths', 'Ưu điểm')}
                      </div>
                      <ul className="space-y-1 pl-4 m-0 text-[var(--text-muted)]">
                        {mech.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="soc-elevated p-3 space-y-1.5">
                      <div className="font-semibold text-[var(--sem-warn-fg)]">
                        {t('Limitations & Bypass Conditions', 'Giới hạn & Điều kiện vượt rào')}
                      </div>
                      <ul className="space-y-1 pl-4 m-0 text-[var(--text-muted)]">
                        {mech.limitations.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {t('Lab Verification Proof:', 'Chứng minh trong Lab:')}{' '}
                      </span>
                      <span className="text-[var(--text-muted)]">{mech.bypassScenario}</span>
                    </div>
                    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {t('Recommended Guidance:', 'Khuyến nghị triển khai:')}{' '}
                      </span>
                      <span className="text-[var(--text-muted)]">{mech.recommendedUsage}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="soc-panel overflow-hidden" aria-labelledby="cors-heading">
            <div className="border-b border-[var(--border-subtle)] px-5 py-4 space-y-1">
              <h2 id="cors-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {t(topics.corsVsCsrf.title, 'Tại sao CORS không phải là lá chắn chống CSRF tổng quát')}
              </h2>
              <p className="max-w-4xl text-xs text-[var(--text-muted)]">
                {t(
                  topics.corsVsCsrf.summary,
                  'CORS chủ yếu chặn JavaScript xuyên nguồn đọc response trả về, nhưng các request đơn giản (HTML Form, Simple fetch()) không kích hoạt OPTIONS preflight vẫn chạm tới server và thay đổi dữ liệu.',
                )}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>{t('Browser Attack Vector', 'Vector tấn công')}</th>
                    <th>{t('Content-Type / Headers', 'Content-Type / Header')}</th>
                    <th>{t('CORS Preflight?', 'Có Preflight?')}</th>
                    <th>{t('Reaches Vulnerable Server?', 'Chạm tới Server?')}</th>
                    <th>{t('Attacker Reads Response?', 'Đọc được Response?')}</th>
                    <th>{t('Operational Explanation', 'Giải thích kỹ thuật')}</th>
                  </tr>
                </thead>
                <tbody>
                  {topics.corsVsCsrf.vectors.map((v) => (
                    <tr key={v.vector}>
                      <td className="font-medium text-xs text-[var(--text-primary)] whitespace-nowrap">
                        {v.vector}
                      </td>
                      <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                        {v.contentType}
                      </td>
                      <td>
                        <BoolCell value={v.triggersPreflight} positiveMeansSafe yesLabel={t('Yes', 'Có')} noLabel={t('No', 'Không')} />
                      </td>
                      <td>
                        <BoolCell value={v.reachesVulnerableServer} positiveMeansSafe={false} yesLabel={t('Yes', 'Có')} noLabel={t('No', 'Không')} />
                      </td>
                      <td>
                        <BoolCell value={v.attackerReadsResponse} positiveMeansSafe={false} yesLabel={t('Yes', 'Có')} noLabel={t('No', 'Không')} />
                      </td>
                      <td className="max-w-md text-xs text-[var(--text-muted)]">{v.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="soc-panel overflow-hidden" aria-labelledby="missing-header-heading">
            <div className="border-b border-[var(--border-subtle)] px-5 py-4 space-y-1">
              <div className="flex items-center gap-2">
                <Warning size={18} weight="regular" className="text-[var(--sem-warn-fg)]" />
                <h2
                  id="missing-header-heading"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  {t(topics.missingHeaderPolicy.title, 'Chính sách Fail-Closed cho Header bị thiếu và Origin: null')}
                </h2>
              </div>
              <p className="max-w-4xl text-xs text-[var(--text-muted)]">
                {t(
                  topics.missingHeaderPolicy.summary,
                  'Thiếu header Origin, Referer hoặc Sec-Fetch-Site tuyệt đối không được xem là bằng chứng của request đáng tin cậy — mặc định hệ thống phải từ chối (fail-closed).',
                )}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>{t('HTTP Header', 'HTTP Header')}</th>
                    <th>{t('Default Policy', 'Chính sách mặc định')}</th>
                    <th>{t('Fallback / Research Policy', 'Cơ chế dự phòng / Nghiên cứu')}</th>
                    <th>{t('Security Rationale', 'Lý do bảo mật')}</th>
                  </tr>
                </thead>
                <tbody>
                  {topics.missingHeaderPolicy.rules.map((rule) => (
                    <tr key={rule.header}>
                      <td className="font-mono-tabular text-xs font-semibold text-[var(--accent)]">
                        {rule.header}
                      </td>
                      <td className="font-mono-tabular text-xs text-[var(--sem-danger-fg)]">
                        {rule.defaultPolicy}
                      </td>
                      <td className="max-w-sm text-xs text-[var(--text-primary)]">
                        {rule.fallbackPolicy}
                      </td>
                      <td className="max-w-md text-xs text-[var(--text-muted)]">
                        {rule.securityRationale}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function BoolCell({
  value,
  positiveMeansSafe,
  yesLabel,
  noLabel,
}: {
  value: boolean;
  positiveMeansSafe: boolean;
  yesLabel: string;
  noLabel: string;
}) {
  const isRisky = positiveMeansSafe ? !value : value;
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold ${
        isRisky ? 'text-[var(--sem-danger-fg)]' : 'text-[var(--sem-allowed-fg)]'
      }`}
    >
      {value ? <Check size={14} weight="regular" /> : <X size={14} weight="regular" />}
      {value ? yesLabel : noLabel}
    </span>
  );
}

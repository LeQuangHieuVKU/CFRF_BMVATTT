import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CheckCircle,
  CheckSquareOffset,
  DownloadSimple,
  FloppyDisk,
  LockSimple,
  Printer,
  ShieldWarning,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import type {
  AdminSettingsDto,
  ModeComparisonDto,
  MonitoringSummaryDto,
  ResetDemoResponse,
  SameSiteMode,
  SecurityEventDto,
  TestCaseWithLatestRunDto,
  TestRunDto,
} from '../types/api';
import {
  Badge,
  ClassificationBadge,
  DecisionBadge,
  EmptyState,
  ErrorBanner,
  HttpStatusBadge,
  PageHeader,
  SkeletonRows,
} from '../components/UiPrimitives';
import { formatCurrency, formatTimestamp } from '../utils/format';
import { openPrintableReport } from '../utils/printableReport';

export function TestsAndSettingsPage() {
  const { user, cookiePolicy, refreshCookiePolicy } = useAuth();
  const { lang, t } = useI18n();
  const [searchParams] = useSearchParams();

  const [cases, setCases] = useState<TestCaseWithLatestRunDto[]>([]);
  const [runs, setRuns] = useState<TestRunDto[]>([]);
  const [recentEvents, setRecentEvents] = useState<SecurityEventDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [testId, setTestId] = useState<string>('TC01');
  const [securityEventId, setSecurityEventId] = useState<string>(
    searchParams.get('eventId') ?? '',
  );
  const [actualHttpStatus, setActualHttpStatus] = useState<string>(
    searchParams.get('status') ?? '200',
  );
  const [runStatus, setRunStatus] = useState<'PASS' | 'FAIL' | 'BLOCKED' | 'SKIPPED'>('PASS');
  const [browserEnvironment, setBrowserEnvironment] = useState<string>(
    'Chrome / localhost:5173',
  );
  const [evidenceNotes, setEvidenceNotes] = useState<string>('');
  const [recordingRun, setRecordingRun] = useState<boolean>(false);
  const [runNotice, setRunNotice] = useState<string | null>(null);
  const [runError, setRunError] = useState<ApiError | null>(null);

  const [exporting, setExporting] = useState<string | null>(null);

  const [settings, setSettings] = useState<AdminSettingsDto | null>(null);
  const [sameSiteMode, setSameSiteMode] = useState<SameSiteMode>('LAX');
  const [allowMissingReferer, setAllowMissingReferer] = useState<boolean>(false);
  const [fetchMetadataFallbackToOrigin, setFetchMetadataFallbackToOrigin] =
    useState<boolean>(false);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);
  const [resettingDemo, setResettingDemo] = useState<boolean>(false);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<ApiError | null>(null);
  const [resetResult, setResetResult] = useState<ResetDemoResponse | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [caseList, runList, evList] = await Promise.all([
        apiRequest<TestCaseWithLatestRunDto[]>('/api/tests/cases'),
        apiRequest<TestRunDto[]>('/api/tests/runs'),
        apiRequest<SecurityEventDto[]>('/api/inspector/events'),
      ]);
      setCases(caseList);
      setRuns(runList);
      setRecentEvents(evList.slice(0, 40));

      if (user.role === 'ADMIN') {
        try {
          const s = await apiRequest<AdminSettingsDto>('/api/admin/settings');
          setSettings(s);
          setSameSiteMode(s.sameSiteMode);
          setAllowMissingReferer(s.allowMissingReferer);
          setFetchMetadataFallbackToOrigin(s.fetchMetadataFallbackToOrigin);
        } catch (err) {
          setAdminError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load admin settings.' }),
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to load test cases and runs.' }),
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
        const [caseList, runList, evList] = await Promise.all([
          apiRequest<TestCaseWithLatestRunDto[]>('/api/tests/cases'),
          apiRequest<TestRunDto[]>('/api/tests/runs'),
          apiRequest<SecurityEventDto[]>('/api/inspector/events'),
        ]);
        if (cancelled) return;
        setCases(caseList);
        setRuns(runList);
        setRecentEvents(evList.slice(0, 40));
        setError(null);

        if (user.role === 'ADMIN') {
          try {
            const s = await apiRequest<AdminSettingsDto>('/api/admin/settings');
            if (cancelled) return;
            setSettings(s);
            setSameSiteMode(s.sameSiteMode);
            setAllowMissingReferer(s.allowMissingReferer);
            setFetchMetadataFallbackToOrigin(s.fetchMetadataFallbackToOrigin);
          } catch (err) {
            if (!cancelled) {
              setAdminError(
                err instanceof ApiError
                  ? err
                  : new ApiError({ status: 0, message: 'Failed to load admin settings.' }),
              );
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load test cases and runs.' }),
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

  const handleRecordRun = async (e: FormEvent) => {
    e.preventDefault();
    setRunError(null);
    setRunNotice(null);

    const parsedStatus = Number(actualHttpStatus);
    if (!Number.isInteger(parsedStatus) || parsedStatus < 100 || parsedStatus > 599) {
      setRunError(
        new ApiError({
          status: 400,
          reasonCode: 'INVALID_TEST_RUN',
          message: t(
            'Actual HTTP status must be a valid HTTP code (e.g., 200, 401, 403, 405).',
            'Mã HTTP thực tế phải là số hợp lệ (ví dụ 200, 401, 403, 405).',
          ),
        }),
      );
      return;
    }

    const parsedEventId = securityEventId.trim() ? Number(securityEventId.trim()) : null;
    if (parsedEventId !== null && (!Number.isInteger(parsedEventId) || parsedEventId <= 0)) {
      setRunError(
        new ApiError({
          status: 400,
          reasonCode: 'INVALID_TEST_RUN',
          message: t(
            'Security Event ID must be a positive integer or left blank.',
            'Security Event ID phải là số nguyên dương hoặc để trống.',
          ),
        }),
      );
      return;
    }

    setRecordingRun(true);
    try {
      const created = await apiRequest<TestRunDto>('/api/tests/runs', {
        method: 'POST',
        body: {
          testId,
          securityEventId: parsedEventId,
          actualHttpStatus: parsedStatus,
          status: runStatus,
          browserEnvironment: browserEnvironment.trim(),
          evidenceNotes: evidenceNotes.trim(),
        },
      });
      setRunNotice(
        t(
          `Recorded Run #${created.id} for ${created.testId} (${created.status}, HTTP ${created.actualHttpStatus}).`,
          `Đã lưu lượt kiểm thử #${created.id} cho ${created.testId} (${created.status}, HTTP ${created.actualHttpStatus}).`,
        ),
      );
      setEvidenceNotes('');
      await loadAll();
    } catch (err) {
      setRunError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: t('Failed to record verification run.', 'Không thể lưu lượt kiểm thử.') }),
      );
    } finally {
      setRecordingRun(false);
    }
  };

  const handleExport = async (format: 'markdown' | 'json') => {
    setExporting(format);
    setError(null);
    try {
      const content = await apiRequest<string>(`/api/tests/export?format=${format}`, {
        responseType: 'text',
      });
      const mime = format === 'json' ? 'application/json' : 'text/markdown;charset=utf-8';
      const ext = format === 'json' ? 'json' : 'md';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `csrf-security-lab-evidence.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: `Failed to export ${format} report.` }),
      );
    } finally {
      setExporting(null);
    }
  };

  const handlePrintPdfReport = async () => {
    if (!user) return;
    setExporting('print');
    setError(null);
    try {
      const [summary, comparison] = await Promise.all([
        apiRequest<MonitoringSummaryDto>('/api/monitoring/summary'),
        apiRequest<ModeComparisonDto[]>('/api/monitoring/comparison'),
      ]);
      openPrintableReport({
        lang,
        generatedAt: new Date().toISOString(),
        generatedBy: `${user.username} (${user.role})`,
        cookiePolicy,
        summary,
        comparison,
        cases,
        runs,
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: t('Failed to compile printable evaluation report.', 'Không thể tạo bản báo cáo in/PDF.') }),
      );
    } finally {
      setExporting(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminNotice(null);
    setSavingSettings(true);
    try {
      const updated = await apiRequest<AdminSettingsDto>('/api/admin/settings', {
        method: 'PUT',
        body: {
          sameSiteMode,
          allowMissingReferer,
          fetchMetadataFallbackToOrigin,
        },
      });
      setSettings(updated);
      setSameSiteMode(updated.sameSiteMode);
      setAllowMissingReferer(updated.allowMissingReferer);
      setFetchMetadataFallbackToOrigin(updated.fetchMetadataFallbackToOrigin);
      await refreshCookiePolicy();
      setAdminNotice(
        t(
          `Updated lab settings (SameSite=${updated.sameSiteMode}). Re-login victim accounts so the browser receives the updated Set-Cookie attribute.`,
          `Đã cập nhật cấu hình Lab (SameSite=${updated.sameSiteMode}). Hãy đăng xuất và đăng nhập lại tài khoản nạn nhân để trình duyệt nhận thuộc tính Set-Cookie mới.`,
        ),
      );
    } catch (err) {
      setAdminError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to update admin settings.' }),
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetDemo = async () => {
    setAdminError(null);
    setAdminNotice(null);
    setResettingDemo(true);
    try {
      const res = await apiRequest<ResetDemoResponse>('/api/admin/reset-demo', {
        method: 'POST',
      });
      setResetResult(res);
      setAdminNotice(
        t(
          `Restored baseline balances for ${res.accountsReset} seeded demo accounts without altering recorded security_events.`,
          `Đã khôi phục số dư mặc định cho ${res.accountsReset} tài khoản demo mà vẫn giữ nguyên lịch sử security_events.`,
        ),
      );
    } catch (err) {
      setAdminError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to reset demo balances.' }),
      );
    } finally {
      setResettingDemo(false);
    }
  };

  const handleProbeNonAdminRbac = async () => {
    setAdminError(null);
    try {
      await apiRequest<AdminSettingsDto>('/api/admin/settings', {
        method: 'PUT',
        body: {
          sameSiteMode: 'STRICT',
          allowMissingReferer: false,
          fetchMetadataFallbackToOrigin: false,
        },
      });
    } catch (err) {
      setAdminError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 403, reasonCode: 'INSUFFICIENT_ROLE', message: 'Access denied.' }),
      );
    }
  };

  if (!user) {
    return (
      <div>
        <PageHeader
          title={t('Tests & Admin Settings', 'Kiểm thử & Cài đặt Quản trị')}
          description={t(
            'Track TC01-TC15 verification runs linked to real SecurityEvent IDs, export evidence reports, and configure Admin Lab Controls.',
            'Theo dõi các lượt kiểm thử TC01–TC15 gắn với SecurityEvent thật, xuất báo cáo bằng chứng và cấu hình chính sách Lab (Admin).',
          )}
        />
        <EmptyState
          title={t('Authentication required', 'Yêu cầu đăng nhập')}
          description={t(
            'Sign in at Banking Simulation (use admin for Lab Controls or alice for TC01-TC15 verification tracking).',
            'Hãy đăng nhập tại Ngân hàng mô phỏng (dùng admin để chỉnh SameSite/reset số dư, hoặc alice để ghi nhận TC01–TC15).',
          )}
          icon={<CheckSquareOffset size={18} weight="regular" />}
          action={
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              {t('Open Banking Simulation', 'Mở Ngân hàng mô phỏng')}
            </Link>
          }
        />
      </div>
    );
  }

  const passedCount = cases.filter((c) => c.latestStatus === 'PASS').length;
  const failedCount = cases.filter((c) => c.latestStatus === 'FAIL').length;
  const notRunCount = cases.filter((c) => c.latestStatus === 'NOT_RUN').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Tests & Admin Settings', 'Kiểm thử & Cài đặt Quản trị')}
        description={t(
          'Manage formal verification catalog TC01-TC15, link recorded SecurityEvent evidence, export reports, and configure runtime lab policies.',
          'Quản lý danh mục 15 ca kiểm thử TC01–TC15, liên kết bằng chứng SecurityEvent thật, xuất báo cáo PDF/Markdown/JSON và cấu hình chính sách Lab.',
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handlePrintPdfReport()}
              className="soc-btn soc-btn-primary text-xs"
            >
              <Printer size={15} weight="regular" />
              <span>
                {exporting === 'print'
                  ? t('Preparing...', 'Đang chuẩn bị...')
                  : t('Print / PDF Report', 'In / Xuất PDF')}
              </span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('markdown')}
              className="soc-btn soc-btn-secondary text-xs"
            >
              <DownloadSimple size={15} weight="regular" />
              <span>
                {exporting === 'markdown'
                  ? t('Exporting...', 'Đang xuất...')
                  : t('Download Markdown', 'Tải Markdown')}
              </span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('json')}
              className="soc-btn soc-btn-secondary text-xs"
            >
              <DownloadSimple size={15} weight="regular" />
              <span>
                {exporting === 'json'
                  ? t('Exporting...', 'Đang xuất...')
                  : t('Download JSON', 'Tải JSON')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="soc-btn soc-btn-secondary text-xs"
            >
              <ArrowsClockwise size={15} weight="regular" />
              <span>{t('Refresh', 'Làm mới')}</span>
            </button>
          </div>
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

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-label={t('Test execution summary', 'Tóm tắt kết quả kiểm thử')}>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('Catalog Cases', 'Tổng ca kiểm thử')}</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {cases.length}
          </div>
        </div>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('Passing (Latest)', 'Đạt (PASS)')}</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-allowed-fg)]">
            {passedCount}
          </div>
        </div>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('Failing (Latest)', 'Thất bại (FAIL)')}</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-danger-fg)]">
            {failedCount}
          </div>
        </div>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">
            {t('Not Run / Recorded Runs', 'Chưa chạy / Tổng lượt ghi')}
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {notRunCount}{' '}
            <span className="text-sm font-normal text-[var(--text-muted)]">
              / {runs.length} {t('runs', 'lượt')}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-6 soc-panel p-5 space-y-4" aria-labelledby="record-run-heading">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h2 id="record-run-heading" className="text-base font-semibold text-[var(--text-primary)]">
              {t('Record Verification Run', 'Ghi nhận lượt kiểm thử')}
            </h2>
            <Badge tone="muted" mono>
              POST /api/tests/runs
            </Badge>
          </div>

          {runError && (
            <ErrorBanner
              status={runError.status}
              reasonCode={runError.reasonCode}
              message={runError.message}
              correlationId={runError.correlationId}
            />
          )}

          {runNotice && (
            <div
              role="status"
              className="rounded-md border border-[var(--sem-allowed-border)] bg-[var(--sem-allowed-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] flex items-center gap-2"
            >
              <CheckCircle size={16} weight="regular" className="text-[var(--sem-allowed-fg)] shrink-0" />
              <span>{runNotice}</span>
            </div>
          )}

          <form onSubmit={handleRecordRun} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="run-test-id" className="soc-label">
                  {t('Test Case (TC01-TC15)', 'Ca kiểm thử (TC01–TC15)')}
                </label>
                <select
                  id="run-test-id"
                  className="soc-input font-mono-tabular"
                  value={testId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTestId(nextId);
                    const matched = cases.find((c) => c.testId === nextId);
                    if (matched) {
                      setActualHttpStatus(String(matched.expectedHttpStatus));
                    }
                  }}
                >
                  {cases.map((c) => (
                    <option key={c.testId} value={c.testId}>
                      {c.testId} — {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="run-status" className="soc-label">
                  {t('Verification Status', 'Kết quả kiểm chứng')}
                </label>
                <select
                  id="run-status"
                  className="soc-input font-mono-tabular"
                  value={runStatus}
                  onChange={(e) =>
                    setRunStatus(e.target.value as 'PASS' | 'FAIL' | 'BLOCKED' | 'SKIPPED')
                  }
                >
                  <option value="PASS">PASS</option>
                  <option value="FAIL">FAIL</option>
                  <option value="BLOCKED">BLOCKED</option>
                  <option value="SKIPPED">SKIPPED</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="run-event-id" className="soc-label">
                  {t('Linked SecurityEvent ID (Optional)', 'ID SecurityEvent liên kết (tùy chọn)')}
                </label>
                <input
                  id="run-event-id"
                  type="number"
                  min="1"
                  className="soc-input font-mono-tabular"
                  value={securityEventId}
                  onChange={(e) => setSecurityEventId(e.target.value)}
                  placeholder="e.g. 12"
                />
              </div>

              <div>
                <label htmlFor="run-http-status" className="soc-label">
                  {t('Actual HTTP Status', 'Mã HTTP thực tế')}
                </label>
                <input
                  id="run-http-status"
                  type="number"
                  min="100"
                  max="599"
                  required
                  className="soc-input font-mono-tabular"
                  value={actualHttpStatus}
                  onChange={(e) => setActualHttpStatus(e.target.value)}
                />
              </div>
            </div>

            {recentEvents.length > 0 && (
              <div>
                <label htmlFor="run-event-picker" className="soc-label">
                  {t('Quick-Pick from Recent Recorded Events', 'Chọn nhanh từ các sự kiện gần đây')}
                </label>
                <select
                  id="run-event-picker"
                  className="soc-input font-mono-tabular text-xs"
                  value=""
                  onChange={(e) => {
                    const idVal = e.target.value;
                    if (!idVal) return;
                    setSecurityEventId(idVal);
                    const ev = recentEvents.find((item) => String(item.id) === idVal);
                    if (ev) {
                      setActualHttpStatus(String(ev.httpStatus));
                    }
                  }}
                >
                  <option value="">
                    {t(
                      'Select a recorded SecurityEvent to auto-fill ID & HTTP status...',
                      'Chọn 1 SecurityEvent đã ghi để tự điền ID và mã HTTP...',
                    )}
                  </option>
                  {recentEvents.map((ev) => (
                    <option key={ev.id} value={String(ev.id)}>
                      #{ev.id} · {ev.httpMethod} {ev.requestPath} · {ev.httpStatus} {ev.reasonCode}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="run-env" className="soc-label">
                {t('Browser / Verification Environment', 'Trình duyệt / Môi trường kiểm thử')}
              </label>
              <input
                id="run-env"
                type="text"
                maxLength={128}
                className="soc-input"
                value={browserEnvironment}
                onChange={(e) => setBrowserEnvironment(e.target.value)}
                placeholder="Chrome / localhost:5173 + 127.0.0.1:5174"
              />
            </div>

            <div>
              <label htmlFor="run-notes" className="soc-label">
                {t('Evidence Notes', 'Ghi chú bằng chứng')}
              </label>
              <textarea
                id="run-notes"
                rows={2}
                className="soc-input"
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                placeholder={t(
                  'Observed HTTP status, reasonCode, DevTools cookie attachment, and balance delta...',
                  'Ghi lại mã HTTP, reasonCode, hành vi gửi cookie trên DevTools và chênh lệch số dư...',
                )}
              />
            </div>

            <button type="submit" disabled={recordingRun} className="soc-btn soc-btn-primary">
              <FloppyDisk size={16} weight="regular" />
              <span>
                {recordingRun
                  ? t('Recording Run...', 'Đang lưu...')
                  : t('Record Verification Run', 'Lưu lượt kiểm thử')}
              </span>
            </button>
          </form>
        </section>

        <section className="xl:col-span-6 soc-panel p-5 space-y-4" aria-labelledby="admin-controls-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={18} weight="regular" className="text-[var(--accent)]" />
              <h2 id="admin-controls-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {t('Admin Lab Controls', 'Bảng điều khiển Quản trị Lab')}
              </h2>
            </div>
            <Badge tone="accent" mono>
              {t('ADMIN ROLE ONLY', 'CHỈ QUYỀN ADMIN')}
            </Badge>
          </div>

          {adminError && (
            <ErrorBanner
              status={adminError.status}
              reasonCode={adminError.reasonCode}
              message={adminError.message}
              correlationId={adminError.correlationId}
            />
          )}

          {adminNotice && (
            <div
              role="status"
              className="rounded-md border border-[var(--sem-allowed-border)] bg-[var(--sem-allowed-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] flex items-start gap-2"
            >
              <CheckCircle size={16} weight="regular" className="text-[var(--sem-allowed-fg)] shrink-0 mt-0.5" />
              <span>{adminNotice}</span>
            </div>
          )}

          {user.role !== 'ADMIN' ? (
            <div className="space-y-4">
              <div className="soc-elevated p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <LockSimple size={16} weight="regular" className="text-[var(--sem-warn-fg)]" />
                  <span>
                    {t(`Signed in as ${user.username} (${user.role})`, `Đang đăng nhập với ${user.username} (${user.role})`)}
                  </span>
                </div>
                <p className="text-[var(--text-muted)]">
                  {t(
                    'Runtime policy controls (SameSite mode, research missing-header toggles, and demo balance reset) require the ADMIN role. Sign in as admin in Banking Simulation to modify settings.',
                    'Các thiết lập thời gian chạy (chế độ SameSite, công tắc nghiên cứu header và đặt lại số dư demo) yêu cầu quyền ADMIN. Hãy đăng nhập tài khoản admin tại Ngân hàng mô phỏng.',
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/banking" className="soc-btn soc-btn-primary text-xs no-underline">
                  {t('Switch to Admin Account', 'Chuyển sang tài khoản Admin')}
                </Link>
                <button
                  type="button"
                  onClick={() => void handleProbeNonAdminRbac()}
                  className="soc-btn soc-btn-secondary text-xs"
                >
                  {t('Verify TC09 403 RBAC Block', 'Thử kiểm chứng chặn quyền TC09 (403)')}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label htmlFor="admin-samesite" className="soc-label">
                  {t('Session Cookie SameSite Policy (Set-Cookie Issuance)', 'Chính sách SameSite của Cookie phiên (Set-Cookie)')}
                </label>
                <select
                  id="admin-samesite"
                  className="soc-input font-mono-tabular"
                  value={sameSiteMode}
                  onChange={(e) => setSameSiteMode(e.target.value as SameSiteMode)}
                >
                  <option value="STRICT">
                    {t(
                      'STRICT — SameSite=Strict (Blocks all cross-site cookie sends)',
                      'STRICT — SameSite=Strict (Chặn gửi cookie mọi request xuyên trang)',
                    )}
                  </option>
                  <option value="LAX">
                    {t(
                      'LAX — SameSite=Lax (Default; allows cross-site top-level GET)',
                      'LAX — SameSite=Lax (Mặc định; vẫn cho phép GET xuyên trang cấp cao nhất)',
                    )}
                  </option>
                  <option value="NONE">
                    {t(
                      'NONE — SameSite=None; Secure (Zero browser CSRF cookie defense)',
                      'NONE — SameSite=None; Secure (Trình duyệt không chặn gửi cookie xuyên trang)',
                    )}
                  </option>
                </select>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  <strong>{t('Re-login guidance:', 'Lưu ý quan trọng:')}</strong>{' '}
                  {t(
                    'Updating SameSite affects future Set-Cookie: JSESSIONID responses. After saving, sign out and sign back in as alice so the browser replaces the stored cookie attribute.',
                    'Thay đổi SameSite áp dụng cho các lần cấp Set-Cookie: JSESSIONID tiếp theo. Sau khi lưu, hãy đăng xuất và đăng nhập lại alice để trình duyệt cập nhật cookie mới.',
                  )}
                </p>
              </div>

              <div className="rounded-md border border-[var(--sem-danger-border)] bg-[var(--sem-danger-bg)]/50 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="admin-allow-missing-referer" className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                    <input
                      id="admin-allow-missing-referer"
                      type="checkbox"
                      checked={allowMissingReferer}
                      onChange={(e) => setAllowMissingReferer(e.target.checked)}
                    />
                    <span>
                      {t(
                        'allowMissingReferer (Referer Validation Endpoint Only)',
                        'allowMissingReferer (Chỉ áp dụng cho endpoint kiểm tra Referer)',
                      )}
                    </span>
                  </label>
                  <ClassificationBadge classification="RESEARCH_ANTI_PATTERN" />
                </div>
                <p className="text-[var(--text-muted)] flex items-start gap-1.5">
                  <ShieldWarning size={15} weight="regular" className="text-[var(--sem-danger-fg)] shrink-0 mt-0.5" />
                  <span>
                    {t(
                      'When enabled, /api/lab/protected/referer/transfer fails open on missing Referer headers to demonstrate why no-referrer bypasses flawed Referer checks (TC13). Never affects Production Banking Chain 4.',
                      'Khi bật, /api/lab/protected/referer/transfer sẽ cho qua request thiếu Referer để minh họa lỗi vượt rào bằng no-referrer (TC13). Không ảnh hưởng đến Ngân hàng Production Chain 4.',
                    )}
                  </span>
                </p>
              </div>

              <div className="soc-elevated p-3.5 space-y-1.5 text-xs">
                <label htmlFor="admin-fetch-fallback" className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    id="admin-fetch-fallback"
                    type="checkbox"
                    checked={fetchMetadataFallbackToOrigin}
                    onChange={(e) => setFetchMetadataFallbackToOrigin(e.target.checked)}
                  />
                  <span>
                    {t(
                      'fetchMetadataFallbackToOrigin (Fetch Metadata Endpoint Only)',
                      'fetchMetadataFallbackToOrigin (Chỉ áp dụng cho endpoint Fetch Metadata)',
                    )}
                  </span>
                </label>
                <p className="text-[var(--text-muted)]">
                  {t(
                    'When disabled (default), missing Sec-Fetch-Site fails closed (403 FETCH_METADATA_MISSING). When enabled, missing Fetch Metadata delegates strictly to exact TrustedOriginMatcher (still rejects missing or null Origin).',
                    'Khi tắt (mặc định), thiếu Sec-Fetch-Site bị chặn ngay (403 FETCH_METADATA_MISSING). Khi bật, hệ thống kiểm tra dự phòng chặt chẽ bằng TrustedOriginMatcher (vẫn chặn thiếu hoặc Origin: null).',
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <button type="submit" disabled={savingSettings} className="soc-btn soc-btn-primary">
                  <FloppyDisk size={16} weight="regular" />
                  <span>
                    {savingSettings
                      ? t('Saving Settings...', 'Đang lưu cấu hình...')
                      : t('Save Lab Settings', 'Lưu cấu hình Lab')}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={resettingDemo}
                  onClick={() => void handleResetDemo()}
                  className="soc-btn soc-btn-secondary"
                >
                  <ArrowCounterClockwise size={16} weight="regular" />
                  <span>
                    {resettingDemo
                      ? t('Resetting Balances...', 'Đang đặt lại số dư...')
                      : t('Reset Demo Balances', 'Đặt lại số dư Demo')}
                  </span>
                </button>
              </div>

              {settings && (
                <div className="text-xs text-[var(--text-muted)] font-mono-tabular">
                  {t('Vulnerable Chain 1 enabled:', 'Chuỗi lỗ hổng Chain 1 đang bật:')}{' '}
                  {String(settings.vulnerableEnabled)}
                </div>
              )}

              {resetResult && (
                <div className="soc-elevated p-3 text-xs space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {t('Restored Demo Account Balances', 'Số dư các tài khoản Demo sau khi đặt lại')}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono-tabular">
                    {Object.entries(resetResult.balances).map(([acc, bal]) => (
                      <div key={acc} className="flex justify-between gap-2 text-[var(--text-muted)]">
                        <span>{acc}</span>
                        <span className="text-[var(--text-primary)]">{formatCurrency(bal)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}
        </section>
      </div>

      <section className="soc-panel overflow-hidden" aria-labelledby="catalog-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="catalog-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            {t('Formal Security Test Catalog (TC01-TC15)', 'Danh mục Ca kiểm thử Bảo mật chính thức (TC01–TC15)')}
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {cases.length} {t('test cases', 'ca kiểm thử')}
          </span>
        </div>

        {loading && cases.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>Test ID</th>
                  <th>{t('Category', 'Nhóm')}</th>
                  <th>{t('Title & Objective', 'Tên & Mục tiêu')}</th>
                  <th>{t('Expected', 'Kỳ vọng')}</th>
                  <th>{t('Latest Status', 'Trạng thái')}</th>
                  <th>{t('Actual HTTP', 'HTTP thực tế')}</th>
                  <th>{t('Evidence Event', 'Sự kiện bằng chứng')}</th>
                  <th>{t('Runs', 'Lượt')}</th>
                  <th>{t('Action', 'Thao tác')}</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((tc) => (
                  <tr key={tc.testId}>
                    <td className="font-mono-tabular text-xs font-semibold text-[var(--accent)]">
                      {tc.testId}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">{tc.category}</td>
                    <td className="max-w-md">
                      <div className="text-xs font-medium text-[var(--text-primary)]">{tc.title}</div>
                      <div className="text-xs text-[var(--text-muted)]">{tc.objective}</div>
                    </td>
                    <td className="font-mono-tabular text-xs whitespace-nowrap">
                      <HttpStatusBadge status={tc.expectedHttpStatus} />{' '}
                      <span className="text-[var(--text-muted)]">{tc.expectedDecision}</span>
                    </td>
                    <td>
                      <DecisionBadge decision={tc.latestStatus} />
                    </td>
                    <td className="font-mono-tabular text-xs">
                      {tc.latestActualHttpStatus !== null ? (
                        <HttpStatusBadge status={tc.latestActualHttpStatus} />
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="font-mono-tabular text-xs">
                      {tc.latestSecurityEventId ? (
                        <Link
                          to={`/inspector?eventId=${tc.latestSecurityEventId}`}
                          className="text-[var(--accent)] no-underline hover:underline"
                        >
                          #{tc.latestSecurityEventId}
                        </Link>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">{tc.runCount}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => {
                          setTestId(tc.testId);
                          setActualHttpStatus(String(tc.expectedHttpStatus));
                          document
                            .getElementById('record-run-heading')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                        className="soc-btn soc-btn-secondary py-1 px-2 text-xs"
                      >
                        {t('Record', 'Ghi nhận')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="soc-panel overflow-hidden" aria-labelledby="runs-history-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="runs-history-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            {t('Recorded Verification Runs', 'Lịch sử các lượt kiểm thử đã ghi nhận')}
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {runs.length} {t('recorded', 'lượt')}
          </span>
        </div>

        {runs.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={t('No test runs recorded yet', 'Chưa có lượt kiểm thử nào được ghi nhận')}
              description={t(
                'Execute test cases and record evidence runs above linked to real SecurityEvent IDs. Recorded runs appear in Markdown, JSON, and PDF exports.',
                'Hãy thực hiện các ca kiểm thử và lưu bằng chứng ở phía trên (gắn với SecurityEvent ID thật) để đưa vào báo cáo Markdown, JSON và PDF.',
              )}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>{t('Run ID', 'Mã lượt')}</th>
                  <th>{t('Executed At', 'Thời điểm')}</th>
                  <th>Test ID</th>
                  <th>{t('Status', 'Trạng thái')}</th>
                  <th>{t('Actual HTTP', 'HTTP thực tế')}</th>
                  <th>Event ID</th>
                  <th>{t('Environment', 'Môi trường')}</th>
                  <th>{t('Notes', 'Ghi chú')}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">#{r.id}</td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {formatTimestamp(r.executedAt)}
                    </td>
                    <td className="font-mono-tabular text-xs font-semibold text-[var(--accent)]">
                      {r.testId}
                    </td>
                    <td>
                      <DecisionBadge decision={r.status} />
                    </td>
                    <td>
                      <HttpStatusBadge status={r.actualHttpStatus} />
                    </td>
                    <td className="font-mono-tabular text-xs">
                      {r.securityEventId ? (
                        <Link
                          to={`/inspector?eventId=${r.securityEventId}`}
                          className="text-[var(--accent)] no-underline hover:underline"
                        >
                          #{r.securityEventId}
                        </Link>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="text-xs text-[var(--text-muted)]">{r.browserEnvironment || '—'}</td>
                    <td className="max-w-sm text-xs text-[var(--text-primary)]">
                      {r.evidenceNotes || '—'}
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

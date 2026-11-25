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
  const [searchParams] = useSearchParams();

  const [cases, setCases] = useState<TestCaseWithLatestRunDto[]>([]);
  const [runs, setRuns] = useState<TestRunDto[]>([]);
  const [recentEvents, setRecentEvents] = useState<SecurityEventDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  // Record Run form state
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

  // Export state
  const [exporting, setExporting] = useState<string | null>(null);

  // Admin settings state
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
          message: 'Actual HTTP status must be a valid HTTP code (e.g., 200, 401, 403, 405).',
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
          message: 'Security Event ID must be a positive integer or left blank.',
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
        `Recorded Run #${created.id} for ${created.testId} (${created.status}, HTTP ${created.actualHttpStatus}).`,
      );
      setEvidenceNotes('');
      await loadAll();
    } catch (err) {
      setRunError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to record verification run.' }),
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
          : new ApiError({ status: 0, message: 'Failed to compile printable evaluation report.' }),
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
        `Updated lab settings (SameSite=${updated.sameSiteMode}). Re-login victim accounts so the browser receives the updated Set-Cookie attribute.`,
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
        `Restored baseline balances for ${res.accountsReset} seeded demo accounts without altering recorded security_events.`,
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
          title="Tests & Admin Settings"
          description="Track TC01-TC15 verification runs linked to real SecurityEvent IDs, export evidence reports, and configure Admin Lab Controls."
        />
        <EmptyState
          title="Authentication required"
          description="Sign in at Banking Simulation (use admin for Lab Controls or alice for TC01-TC15 verification tracking)."
          icon={<CheckSquareOffset size={18} weight="regular" />}
          action={
            <Link to="/banking" className="soc-btn soc-btn-primary no-underline">
              Open Banking Simulation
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
        title="Tests & Admin Settings"
        description="Manage formal verification catalog TC01-TC15, link recorded SecurityEvent evidence, export reports, and configure runtime lab policies."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handlePrintPdfReport()}
              className="soc-btn soc-btn-primary text-xs"
            >
              <Printer size={15} weight="regular" />
              <span>{exporting === 'print' ? 'Preparing...' : 'Print / PDF Report'}</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('markdown')}
              className="soc-btn soc-btn-secondary text-xs"
            >
              <DownloadSimple size={15} weight="regular" />
              <span>{exporting === 'markdown' ? 'Exporting...' : 'Download Markdown'}</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('json')}
              className="soc-btn soc-btn-secondary text-xs"
            >
              <DownloadSimple size={15} weight="regular" />
              <span>{exporting === 'json' ? 'Exporting...' : 'Download JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="soc-btn soc-btn-secondary text-xs"
            >
              <ArrowsClockwise size={15} weight="regular" />
              <span>Refresh</span>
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

      {/* Test Summary Strip */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-label="Test execution summary">
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">Catalog Cases</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {cases.length}
          </div>
        </div>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">Passing (Latest)</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-allowed-fg)]">
            {passedCount}
          </div>
        </div>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">Failing (Latest)</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--sem-danger-fg)]">
            {failedCount}
          </div>
        </div>
        <div className="soc-panel p-4">
          <div className="text-xs text-[var(--text-muted)]">Not Run / Recorded Runs</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {notRunCount}{' '}
            <span className="text-sm font-normal text-[var(--text-muted)]">/ {runs.length} runs</span>
          </div>
        </div>
      </section>

      {/* Split Workspace: Record Run + Admin Lab Controls */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Record Verification Run Form */}
        <section className="xl:col-span-6 soc-panel p-5 space-y-4" aria-labelledby="record-run-heading">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h2 id="record-run-heading" className="text-base font-semibold text-[var(--text-primary)]">
              Record Verification Run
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
                  Test Case (TC01-TC15)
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
                  Verification Status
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
                  Linked SecurityEvent ID (Optional)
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
                  Actual HTTP Status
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
                  Quick-Pick from Recent Recorded Events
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
                  <option value="">Select a recorded SecurityEvent to auto-fill ID &amp; HTTP status...</option>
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
                Browser / Verification Environment
              </label>
              <input
                id="run-env"
                type="text"
                maxLength={128}
                className="soc-input"
                value={browserEnvironment}
                onChange={(e) => setBrowserEnvironment(e.target.value)}
                placeholder="Chrome 131 / localhost:5173 + 127.0.0.1:5174"
              />
            </div>

            <div>
              <label htmlFor="run-notes" className="soc-label">
                Evidence Notes
              </label>
              <textarea
                id="run-notes"
                rows={2}
                className="soc-input"
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                placeholder="Observed HTTP status, reasonCode, DevTools cookie attachment, and balance delta..."
              />
            </div>

            <button
              type="submit"
              disabled={recordingRun}
              className="soc-btn soc-btn-primary"
            >
              <FloppyDisk size={16} weight="regular" />
              <span>{recordingRun ? 'Recording Run...' : 'Record Verification Run'}</span>
            </button>
          </form>
        </section>

        {/* Admin Lab Controls */}
        <section className="xl:col-span-6 soc-panel p-5 space-y-4" aria-labelledby="admin-controls-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={18} weight="regular" className="text-[var(--accent)]" />
              <h2 id="admin-controls-heading" className="text-base font-semibold text-[var(--text-primary)]">
                Admin Lab Controls
              </h2>
            </div>
            <Badge tone="accent" mono>
              ADMIN ROLE ONLY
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
                  <span>Signed in as {user.username} ({user.role})</span>
                </div>
                <p className="text-[var(--text-muted)]">
                  Runtime policy controls (<code className="font-mono-tabular">SameSite</code> mode, research
                  missing-header toggles, and demo balance reset) require the <code className="font-mono-tabular">ADMIN</code> role.
                  Sign in as <code className="font-mono-tabular">admin</code> in Banking Simulation to modify settings.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/banking" className="soc-btn soc-btn-primary text-xs no-underline">
                  Switch to Admin Account
                </Link>
                <button
                  type="button"
                  onClick={() => void handleProbeNonAdminRbac()}
                  className="soc-btn soc-btn-secondary text-xs"
                >
                  Verify TC09 403 RBAC Block
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label htmlFor="admin-samesite" className="soc-label">
                  Session Cookie SameSite Policy (Set-Cookie Issuance)
                </label>
                <select
                  id="admin-samesite"
                  className="soc-input font-mono-tabular"
                  value={sameSiteMode}
                  onChange={(e) => setSameSiteMode(e.target.value as SameSiteMode)}
                >
                  <option value="STRICT">STRICT — SameSite=Strict (Blocks all cross-site cookie sends)</option>
                  <option value="LAX">LAX — SameSite=Lax (Default; allows cross-site top-level GET)</option>
                  <option value="NONE">NONE — SameSite=None; Secure (Zero browser CSRF cookie defense)</option>
                </select>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  <strong>Re-login guidance:</strong> Updating SameSite affects future{' '}
                  <code className="font-mono-tabular">Set-Cookie: JSESSIONID</code> responses. After saving, sign out
                  and sign back in as <code className="font-mono-tabular">alice</code> so Chrome replaces the stored cookie attribute.
                </p>
              </div>

              {/* Research Anti-Pattern Toggle */}
              <div className="rounded-md border border-[var(--sem-danger-border)] bg-[var(--sem-danger-bg)]/50 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="admin-allow-missing-referer" className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                    <input
                      id="admin-allow-missing-referer"
                      type="checkbox"
                      checked={allowMissingReferer}
                      onChange={(e) => setAllowMissingReferer(e.target.checked)}
                    />
                    <span>allowMissingReferer (Referer Validation Endpoint Only)</span>
                  </label>
                  <ClassificationBadge classification="RESEARCH_ANTI_PATTERN" />
                </div>
                <p className="text-[var(--text-muted)] flex items-start gap-1.5">
                  <ShieldWarning size={15} weight="regular" className="text-[var(--sem-danger-fg)] shrink-0 mt-0.5" />
                  <span>
                    When enabled, <code className="font-mono-tabular">/api/lab/protected/referer/transfer</code> fails
                    open on missing <code className="font-mono-tabular">Referer</code> headers to demonstrate why
                    <code className="font-mono-tabular"> no-referrer</code> bypasses flawed Referer checks (TC13). Never affects Production Banking Chain 4.
                  </span>
                </p>
              </div>

              {/* Fetch Metadata Fallback Toggle */}
              <div className="soc-elevated p-3.5 space-y-1.5 text-xs">
                <label htmlFor="admin-fetch-fallback" className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    id="admin-fetch-fallback"
                    type="checkbox"
                    checked={fetchMetadataFallbackToOrigin}
                    onChange={(e) => setFetchMetadataFallbackToOrigin(e.target.checked)}
                  />
                  <span>fetchMetadataFallbackToOrigin (Fetch Metadata Endpoint Only)</span>
                </label>
                <p className="text-[var(--text-muted)]">
                  When disabled (default), missing <code className="font-mono-tabular">Sec-Fetch-Site</code> fails
                  closed (<code className="font-mono-tabular">403 FETCH_METADATA_MISSING</code>). When enabled, missing
                  Fetch Metadata delegates strictly to exact <code className="font-mono-tabular">TrustedOriginMatcher</code>{' '}
                  (still rejects missing or <code className="font-mono-tabular">null</code> Origin).
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="soc-btn soc-btn-primary"
                >
                  <FloppyDisk size={16} weight="regular" />
                  <span>{savingSettings ? 'Saving Settings...' : 'Save Lab Settings'}</span>
                </button>

                <button
                  type="button"
                  disabled={resettingDemo}
                  onClick={() => void handleResetDemo()}
                  className="soc-btn soc-btn-secondary"
                >
                  <ArrowCounterClockwise size={16} weight="regular" />
                  <span>{resettingDemo ? 'Resetting Balances...' : 'Reset Demo Balances'}</span>
                </button>
              </div>

              {settings && (
                <div className="text-xs text-[var(--text-muted)] font-mono-tabular">
                  Vulnerable Chain 1 enabled: {String(settings.vulnerableEnabled)}
                </div>
              )}

              {resetResult && (
                <div className="soc-elevated p-3 text-xs space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">Restored Demo Account Balances</div>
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

      {/* TC01-TC15 Catalog Table */}
      <section className="soc-panel overflow-hidden" aria-labelledby="catalog-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="catalog-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Formal Security Test Catalog (TC01-TC15)
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {cases.length} test cases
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
                  <th>Category</th>
                  <th>Title &amp; Objective</th>
                  <th>Expected</th>
                  <th>Latest Status</th>
                  <th>Actual HTTP</th>
                  <th>Evidence Event</th>
                  <th>Runs</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((tc) => (
                  <tr key={tc.testId}>
                    <td className="font-mono-tabular text-xs font-semibold text-[var(--accent)]">
                      {tc.testId}
                    </td>
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {tc.category}
                    </td>
                    <td className="max-w-md">
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        {tc.title}
                      </div>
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
                    <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {tc.runCount}
                    </td>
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
                        Record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recorded Runs History Table */}
      <section className="soc-panel overflow-hidden" aria-labelledby="runs-history-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="runs-history-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Recorded Verification Runs
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {runs.length} recorded
          </span>
        </div>

        {runs.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No test runs recorded yet"
              description="Execute test cases and record evidence runs above linked to real SecurityEvent IDs. Recorded runs appear in Markdown and JSON exports."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Executed At</th>
                  <th>Test ID</th>
                  <th>Status</th>
                  <th>Actual HTTP</th>
                  <th>Event ID</th>
                  <th>Environment</th>
                  <th>Notes</th>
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
                    <td className="text-xs text-[var(--text-muted)]">
                      {r.browserEnvironment || '—'}
                    </td>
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

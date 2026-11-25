import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowsClockwise,
  Check,
  FunnelSimple,
  LockKey,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import type { SecurityEventDto } from '../types/api';
import {
  Badge,
  DecisionBadge,
  EmptyState,
  ErrorBanner,
  HttpStatusBadge,
  PageHeader,
  SkeletonRows,
} from '../components/UiPrimitives';
import { formatTimestamp } from '../utils/format';

const PROTECTION_MODES = [
  'ALL',
  'VULNERABLE',
  'SYNCHRONIZER_TOKEN',
  'DOUBLE_SUBMIT_NAIVE',
  'DOUBLE_SUBMIT_SIGNED',
  'ORIGIN_VALIDATION',
  'REFERER_VALIDATION',
  'FETCH_METADATA',
  'PRODUCTION_LAYERED',
  'AUTH_SESSION',
];

const REASON_CODES = [
  'ALL',
  'VALID',
  'UNAUTHENTICATED_OR_EXPIRED',
  'CSRF_TOKEN_MISSING',
  'CSRF_TOKEN_INVALID',
  'CSRF_TOKEN_MISMATCH',
  'DOUBLE_SUBMIT_COOKIE_MISSING',
  'DOUBLE_SUBMIT_MISMATCH',
  'DOUBLE_SUBMIT_SIGNATURE_INVALID',
  'ORIGIN_MISSING',
  'ORIGIN_NULL',
  'ORIGIN_UNTRUSTED',
  'REFERER_MISSING',
  'REFERER_UNTRUSTED',
  'FETCH_METADATA_CROSS_SITE',
  'FETCH_METADATA_MISSING',
  'CONTENT_TYPE_INVALID',
  'UNAUTHORIZED_ACCOUNT_ACCESS',
  'INSUFFICIENT_ROLE',
  'METHOD_NOT_ALLOWED',
];

export function RequestInspectorPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modeFilter, setModeFilter] = useState<string>('ALL');
  const [decisionFilter, setDecisionFilter] = useState<string>('ALL');
  const [reasonFilter, setReasonFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [events, setEvents] = useState<SecurityEventDto[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<SecurityEventDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  const requestedEventId = searchParams.get('eventId');

  const loadEvents = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (modeFilter !== 'ALL') qs.set('protectionMode', modeFilter);
      if (decisionFilter !== 'ALL') qs.set('decision', decisionFilter);
      if (reasonFilter !== 'ALL') qs.set('reasonCode', reasonFilter);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());

      const url = `/api/inspector/events${qs.toString() ? `?${qs.toString()}` : ''}`;
      const list = await apiRequest<SecurityEventDto[]>(url);
      setEvents(list);

      if (requestedEventId) {
        const numericId = Number(requestedEventId);
        const inList = list.find((e) => e.id === numericId);
        if (inList) {
          setSelectedEvent(inList);
        } else if (Number.isFinite(numericId) && numericId > 0) {
          const single = await apiRequest<SecurityEventDto>(
            `/api/inspector/events/${numericId}`,
          ).catch(() => null);
          setSelectedEvent(single ?? list[0] ?? null);
        }
      } else {
        setSelectedEvent((prev) =>
          prev && list.some((e) => e.id === prev.id) ? prev : list[0] ?? null,
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to load security events.' }),
      );
    } finally {
      setLoading(false);
    }
  }, [user, modeFilter, decisionFilter, reasonFilter, searchQuery, requestedEventId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const qs = new URLSearchParams();
        if (modeFilter !== 'ALL') qs.set('protectionMode', modeFilter);
        if (decisionFilter !== 'ALL') qs.set('decision', decisionFilter);
        if (reasonFilter !== 'ALL') qs.set('reasonCode', reasonFilter);
        if (searchQuery.trim()) qs.set('search', searchQuery.trim());

        const url = `/api/inspector/events${qs.toString() ? `?${qs.toString()}` : ''}`;
        const list = await apiRequest<SecurityEventDto[]>(url);
        if (cancelled) return;
        setEvents(list);
        setError(null);

        if (requestedEventId) {
          const numericId = Number(requestedEventId);
          const inList = list.find((e) => e.id === numericId);
          if (inList) {
            setSelectedEvent(inList);
          } else if (Number.isFinite(numericId) && numericId > 0) {
            const single = await apiRequest<SecurityEventDto>(
              `/api/inspector/events/${numericId}`,
            ).catch(() => null);
            if (!cancelled) setSelectedEvent(single ?? list[0] ?? null);
          }
        } else {
          setSelectedEvent((prev) =>
            prev && list.some((e) => e.id === prev.id) ? prev : list[0] ?? null,
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to load security events.' }),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, modeFilter, decisionFilter, reasonFilter, searchQuery, requestedEventId]);

  const handleSelectEvent = async (ev: SecurityEventDto) => {
    setSelectedEvent(ev);
    setSearchParams({ eventId: String(ev.id) }, { replace: true });
    try {
      const full = await apiRequest<SecurityEventDto>(`/api/inspector/events/${ev.id}`);
      setSelectedEvent(full);
    } catch {
      // keep already loaded list entry
    }
  };

  if (!user) {
    return (
      <div>
        <PageHeader
          title={t('Request Inspector', 'Soi gói tin HTTP (Request Inspector)')}
          description={t(
            'Forensic HTTP header inspection, boolean presence flags, and validation decision traces.',
            'Phân tích chi tiết header HTTP an toàn, cờ boolean hiện diện và luồng ra quyết định kiểm duyệt.',
          )}
        />
        <EmptyState
          title={t('Authentication required', 'Yêu cầu đăng nhập')}
          description={t(
            'Sign in at Banking Simulation to inspect persisted SecurityEvent telemetry.',
            'Hãy đăng nhập tại Ngân hàng mô phỏng để kiểm tra các bản ghi SecurityEvent.',
          )}
          icon={<MagnifyingGlass size={18} weight="regular" />}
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
    <div className="space-y-5">
      <PageHeader
        title={t('Request Inspector', 'Soi gói tin HTTP (Request Inspector)')}
        description={t(
          'Inspect safe HTTP telemetry, boolean presence flags, and filter-chain decision traces captured by RequestRecordingFilter.',
          'Kiểm tra metadata HTTP an toàn, các cờ boolean và vết định tuyến filter-chain do RequestRecordingFilter ghi nhận.',
        )}
        actions={
          <button
            type="button"
            onClick={() => void loadEvents()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>{t('Refresh Events', 'Làm mới sự kiện')}</span>
          </button>
        }
      />

      <div className="soc-elevated flex items-start gap-3 px-4 py-3 text-xs">
        <LockKey size={18} weight="regular" className="text-[var(--sem-allowed-fg)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-semibold text-[var(--text-primary)]">
            {t(
              'Zero Raw Secrets / Zero Derived Fingerprints Policy',
              'Chính sách Không lưu Secret thô / Không lưu Fingerprint dẫn xuất',
            )}
          </div>
          <p className="text-[var(--text-muted)]">
            {t(
              'security_events never stores passwords, raw JSESSIONID values, raw CSRF tokens, or hashes/fingerprints derived from session or CSRF secrets. Query strings are stripped from Referer headers prior to persistence.',
              'Bảng security_events tuyệt đối không lưu mật khẩu, giá trị JSESSIONID thô, CSRF token thô hay mã băm/fingerprint dẫn xuất. Chuỗi truy vấn (query string) của Referer cũng được lược bỏ trước khi lưu.',
            )}
          </p>
        </div>
      </div>

      <section className="soc-panel p-4" aria-label={t('Event filters', 'Bộ lọc sự kiện')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="filter-mode" className="soc-label">
              {t('Protection Mode', 'Chế độ phòng thủ')}
            </label>
            <select
              id="filter-mode"
              className="soc-input font-mono-tabular text-xs"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
            >
              {PROTECTION_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-decision" className="soc-label">
              {t('Decision', 'Quyết định')}
            </label>
            <select
              id="filter-decision"
              className="soc-input font-mono-tabular text-xs"
              value={decisionFilter}
              onChange={(e) => setDecisionFilter(e.target.value)}
            >
              <option value="ALL">ALL</option>
              <option value="ALLOWED">ALLOWED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-reason" className="soc-label">
              {t('Reason Code', 'Mã lý do')}
            </label>
            <select
              id="filter-reason"
              className="soc-input font-mono-tabular text-xs"
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value)}
            >
              {REASON_CODES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="filter-search" className="soc-label">
              {t('Search Path, Origin, or Correlation ID', 'Tìm theo Đường dẫn, Origin hoặc Correlation ID')}
            </label>
            <div className="flex gap-2">
              <input
                id="filter-search"
                type="search"
                className="soc-input font-mono-tabular text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="/api/lab/protected/origin/transfer"
              />
              <button
                type="button"
                onClick={() => {
                  setModeFilter('ALL');
                  setDecisionFilter('ALL');
                  setReasonFilter('ALL');
                  setSearchQuery('');
                }}
                className="soc-btn soc-btn-secondary shrink-0 text-xs"
                title={t('Reset all filters', 'Xóa tất cả bộ lọc')}
              >
                <FunnelSimple size={15} weight="regular" />
                <span>{t('Clear', 'Xóa lọc')}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <ErrorBanner
          status={error.status}
          reasonCode={error.reasonCode}
          message={error.message}
          correlationId={error.correlationId}
        />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7 soc-panel overflow-hidden" aria-labelledby="events-table-heading">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <h2 id="events-table-heading" className="text-sm font-semibold text-[var(--text-primary)]">
              {t('Captured Security Events', 'Danh sách sự kiện đã ghi nhận')}
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              {events.length} {t('matching (max 200)', 'bản ghi (tối đa 200)')}
            </span>
          </div>

          {loading && events.length === 0 ? (
            <SkeletonRows rows={6} />
          ) : events.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title={t('No matching security events', 'Không tìm thấy sự kiện phù hợp')}
                description={t(
                  'No rows match the active filter criteria, or no banking/lab requests have been recorded yet.',
                  'Không có bản ghi nào khớp điều kiện lọc hiện tại, hoặc chưa có request ngân hàng/lab nào được ghi.',
                )}
              />
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>{t('Time', 'Thời gian')}</th>
                    <th>{t('Request', 'Yêu cầu')}</th>
                    <th>{t('Mode', 'Chế độ')}</th>
                    <th>{t('Status', 'Mã')}</th>
                    <th>{t('Decision', 'Quyết định')}</th>
                    <th>{t('Reason', 'Lý do')}</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((ev) => {
                    const isSelected = selectedEvent?.id === ev.id;
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => void handleSelectEvent(ev)}
                        className={`cursor-pointer ${isSelected ? 'bg-[var(--accent-soft)]' : ''}`}
                      >
                        <td className="font-mono-tabular text-xs text-[var(--text-muted)]">#{ev.id}</td>
                        <td className="font-mono-tabular text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {formatTimestamp(ev.occurredAt)}
                        </td>
                        <td className="font-mono-tabular text-xs text-[var(--text-primary)] max-w-[230px] truncate">
                          <span className="font-semibold text-[var(--accent)] mr-1.5">
                            {ev.httpMethod}
                          </span>
                          {ev.requestPath}
                        </td>
                        <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                          {ev.protectionMode}
                        </td>
                        <td>
                          <HttpStatusBadge status={ev.httpStatus} />
                        </td>
                        <td>
                          <DecisionBadge decision={ev.decision} />
                        </td>
                        <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                          {ev.reasonCode}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 soc-panel p-5 space-y-5 h-fit" aria-labelledby="forensic-heading">
          {!selectedEvent ? (
            <EmptyState
              title={t('Select an event to inspect', 'Chọn một sự kiện để phân tích')}
              description={t(
                'Click any row in the Captured Security Events table to inspect its safe headers, boolean presence flags, and validation decision trace.',
                'Bấm vào bất kỳ dòng nào bên trái để xem chi tiết header an toàn, cờ boolean hiện diện và vết quyết định kiểm duyệt.',
              )}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="forensic-heading" className="text-base font-semibold text-[var(--text-primary)]">
                      {t(`Event #${selectedEvent.id}`, `Sự kiện #${selectedEvent.id}`)}
                    </h2>
                    <HttpStatusBadge status={selectedEvent.httpStatus} />
                    <DecisionBadge decision={selectedEvent.decision} />
                  </div>
                  <p className="font-mono-tabular text-xs text-[var(--accent)] break-all">
                    {selectedEvent.httpMethod} {selectedEvent.requestPath}
                  </p>
                </div>
                <Link
                  to={`/tests?eventId=${selectedEvent.id}&status=${selectedEvent.httpStatus}`}
                  className="soc-btn soc-btn-secondary text-xs py-1 px-2.5 no-underline"
                >
                  {t('Link to Test Run', 'Gắn vào Test Run')}
                </Link>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('Decision Trace & Routing', 'Vết ra quyết định & Định tuyến')}
                </h3>
                <dl className="soc-elevated p-3 grid grid-cols-2 gap-y-2 gap-x-3 text-xs">
                  <dt className="text-[var(--text-muted)]">{t('Security Chain', 'Chuỗi bảo mật')}</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.chainName}
                  </dd>
                  <dt className="text-[var(--text-muted)]">{t('Protection Mode', 'Chế độ phòng thủ')}</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.protectionMode}
                  </dd>
                  <dt className="text-[var(--text-muted)]">{t('Reason Code', 'Mã lý do')}</dt>
                  <dd className="font-mono-tabular text-right font-semibold text-[var(--text-primary)]">
                    {selectedEvent.reasonCode}
                  </dd>
                  <dt className="text-[var(--text-muted)]">{t('Active SameSite Mode', 'Chế độ SameSite')}</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.configuredSamesiteMode}
                  </dd>
                  <dt className="text-[var(--text-muted)]">{t('Latency', 'Độ trễ')}</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.latencyMs} ms
                  </dd>
                  <dt className="text-[var(--text-muted)]">{t('Correlation ID', 'Mã tương quan')}</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-muted)] break-all">
                    {selectedEvent.correlationId}
                  </dd>
                </dl>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('Safe Captured Headers', 'Các HTTP Header an toàn đã ghi')}
                </h3>
                <dl className="soc-elevated p-3 space-y-2 text-xs">
                  <HeaderRow name="Origin" value={selectedEvent.originHeader} absentText={t('Absent', 'Không có')} />
                  <HeaderRow
                    name={t('Referer (sanitized)', 'Referer (đã lọc query)')}
                    value={selectedEvent.refererHeader}
                    absentText={t('Absent', 'Không có')}
                  />
                  <HeaderRow name="Sec-Fetch-Site" value={selectedEvent.secFetchSite} absentText={t('Absent', 'Không có')} />
                  <HeaderRow name="Sec-Fetch-Mode" value={selectedEvent.secFetchMode} absentText={t('Absent', 'Không có')} />
                  <HeaderRow name="Sec-Fetch-Dest" value={selectedEvent.secFetchDest} absentText={t('Absent', 'Không có')} />
                  <HeaderRow name="Content-Type" value={selectedEvent.contentType} absentText={t('Absent', 'Không có')} />
                </dl>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('Boolean Presence Flags (No Raw Secrets)', 'Cờ hiện diện Boolean (không lưu secret thô)')}
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <FlagPill label={t('Session Cookie', 'Cookie phiên')} value={selectedEvent.sessionCookiePresent} />
                  <FlagPill label={t('Auth Principal', 'Đã xác thực')} value={selectedEvent.authenticatedPrincipalPresent} />
                  <FlagPill label={t('CSRF Cookie', 'Cookie CSRF')} value={selectedEvent.csrfCookiePresent} />
                  <FlagPill label={t('CSRF Submitted', 'Có gửi CSRF')} value={selectedEvent.csrfTokenSubmitted} />
                </div>
                <div className="flex items-center justify-between soc-elevated px-3 py-2 text-xs">
                  <span className="text-[var(--text-muted)]">
                    {t('CSRF Token Transport', 'Kênh truyền CSRF Token')}
                  </span>
                  <Badge tone="muted" mono>
                    {selectedEvent.csrfTokenTransport}
                  </Badge>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function HeaderRow({
  name,
  value,
  absentText,
}: {
  name: string;
  value: string | null;
  absentText: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)]/60 pb-1.5 last:border-b-0 last:pb-0">
      <dt className="font-mono-tabular text-[var(--text-muted)] shrink-0">{name}</dt>
      <dd
        className={`font-mono-tabular text-right break-all ${
          value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] italic'
        }`}
      >
        {value ?? absentText}
      </dd>
    </div>
  );
}

function FlagPill({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span
        className={`inline-flex items-center gap-1 font-mono-tabular font-semibold ${
          value ? 'text-[var(--sem-allowed-fg)]' : 'text-[var(--text-muted)]'
        }`}
      >
        {value ? <Check size={14} weight="regular" /> : <X size={14} weight="regular" />}
        {String(value)}
      </span>
    </div>
  );
}

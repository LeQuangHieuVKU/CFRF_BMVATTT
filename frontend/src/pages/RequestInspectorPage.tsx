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
          title="Request Inspector"
          description="Forensic HTTP header inspection, boolean presence flags, and validation decision traces."
        />
        <EmptyState
          title="Authentication required"
          description="Sign in at Banking Simulation to inspect persisted SecurityEvent telemetry."
          icon={<MagnifyingGlass size={18} weight="regular" />}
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
    <div className="space-y-5">
      <PageHeader
        title="Request Inspector"
        description="Inspect safe HTTP telemetry, boolean presence flags, and filter-chain decision traces captured by RequestRecordingFilter."
        actions={
          <button
            type="button"
            onClick={() => void loadEvents()}
            className="soc-btn soc-btn-secondary"
          >
            <ArrowsClockwise size={16} weight="regular" />
            <span>Refresh Events</span>
          </button>
        }
      />

      {/* Zero Raw Secrets / Zero Derived Fingerprints Guarantee Banner */}
      <div className="soc-elevated flex items-start gap-3 px-4 py-3 text-xs">
        <LockKey size={18} weight="regular" className="text-[var(--sem-allowed-fg)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-semibold text-[var(--text-primary)]">
            Zero Raw Secrets / Zero Derived Fingerprints Policy
          </div>
          <p className="text-[var(--text-muted)]">
            <code className="font-mono-tabular">security_events</code> never stores passwords, raw{' '}
            <code className="font-mono-tabular">JSESSIONID</code> values, raw CSRF tokens, or hashes/fingerprints derived
            from session or CSRF secrets. Query strings are stripped from{' '}
            <code className="font-mono-tabular">Referer</code> headers prior to persistence.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="soc-panel p-4" aria-label="Event filters">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="filter-mode" className="soc-label">
              Protection Mode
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
              Decision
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
              Reason Code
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
              Search Path, Origin, or Correlation ID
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
                title="Reset all filters"
              >
                <FunnelSimple size={15} weight="regular" />
                <span>Clear</span>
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

      {/* Split Table + Forensic Detail Drawer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7 soc-panel overflow-hidden" aria-labelledby="events-table-heading">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <h2 id="events-table-heading" className="text-sm font-semibold text-[var(--text-primary)]">
              Captured Security Events
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              {events.length} matching (max 200)
            </span>
          </div>

          {loading && events.length === 0 ? (
            <SkeletonRows rows={6} />
          ) : events.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No matching security events"
                description="No rows match the active filter criteria, or no banking/lab requests have been recorded yet."
              />
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Time</th>
                    <th>Request</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th>Decision</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((ev) => {
                    const isSelected = selectedEvent?.id === ev.id;
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => void handleSelectEvent(ev)}
                        className={`cursor-pointer ${
                          isSelected ? 'bg-[var(--accent-soft)]' : ''
                        }`}
                      >
                        <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                          #{ev.id}
                        </td>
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

        {/* Forensic Detail Panel */}
        <section className="xl:col-span-5 soc-panel p-5 space-y-5 h-fit" aria-labelledby="forensic-heading">
          {!selectedEvent ? (
            <EmptyState
              title="Select an event to inspect"
              description="Click any row in the Captured Security Events table to inspect its safe headers, boolean presence flags, and validation decision trace."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="forensic-heading" className="text-base font-semibold text-[var(--text-primary)]">
                      Event #{selectedEvent.id}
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
                  Link to Test Run
                </Link>
              </div>

              {/* Validation Decision Trace */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Decision Trace &amp; Routing
                </h3>
                <dl className="soc-elevated p-3 grid grid-cols-2 gap-y-2 gap-x-3 text-xs">
                  <dt className="text-[var(--text-muted)]">Security Chain</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.chainName}
                  </dd>
                  <dt className="text-[var(--text-muted)]">Protection Mode</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.protectionMode}
                  </dd>
                  <dt className="text-[var(--text-muted)]">Reason Code</dt>
                  <dd className="font-mono-tabular text-right font-semibold text-[var(--text-primary)]">
                    {selectedEvent.reasonCode}
                  </dd>
                  <dt className="text-[var(--text-muted)]">Active SameSite Mode</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.configuredSamesiteMode}
                  </dd>
                  <dt className="text-[var(--text-muted)]">Latency</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
                    {selectedEvent.latencyMs} ms
                  </dd>
                  <dt className="text-[var(--text-muted)]">Correlation ID</dt>
                  <dd className="font-mono-tabular text-right text-[var(--text-muted)] break-all">
                    {selectedEvent.correlationId}
                  </dd>
                </dl>
              </div>

              {/* Safe Headers */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Safe Captured Headers
                </h3>
                <dl className="soc-elevated p-3 space-y-2 text-xs">
                  <HeaderRow name="Origin" value={selectedEvent.originHeader} />
                  <HeaderRow name="Referer (sanitized)" value={selectedEvent.refererHeader} />
                  <HeaderRow name="Sec-Fetch-Site" value={selectedEvent.secFetchSite} />
                  <HeaderRow name="Sec-Fetch-Mode" value={selectedEvent.secFetchMode} />
                  <HeaderRow name="Sec-Fetch-Dest" value={selectedEvent.secFetchDest} />
                  <HeaderRow name="Content-Type" value={selectedEvent.contentType} />
                </dl>
              </div>

              {/* Boolean Presence Flags */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Boolean Presence Flags (No Raw Secrets)
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <FlagPill label="Session Cookie" value={selectedEvent.sessionCookiePresent} />
                  <FlagPill
                    label="Auth Principal"
                    value={selectedEvent.authenticatedPrincipalPresent}
                  />
                  <FlagPill label="CSRF Cookie" value={selectedEvent.csrfCookiePresent} />
                  <FlagPill label="CSRF Submitted" value={selectedEvent.csrfTokenSubmitted} />
                </div>
                <div className="flex items-center justify-between soc-elevated px-3 py-2 text-xs">
                  <span className="text-[var(--text-muted)]">CSRF Token Transport</span>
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

function HeaderRow({ name, value }: { name: string; value: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)]/60 pb-1.5 last:border-b-0 last:pb-0">
      <dt className="font-mono-tabular text-[var(--text-muted)] shrink-0">{name}</dt>
      <dd
        className={`font-mono-tabular text-right break-all ${
          value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] italic'
        }`}
      >
        {value ?? 'Absent'}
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

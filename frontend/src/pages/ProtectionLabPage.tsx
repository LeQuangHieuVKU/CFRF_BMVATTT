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

export function ProtectionLabPage() {
  const { user, cookiePolicy } = useAuth();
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
        // scenario === 'missing-token': omit header intentionally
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
          // cookie present, header omitted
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
          title="Protection Lab"
          description="Evaluate all 6 server-validated CSRF defenses in isolation alongside browser-enforced SameSite cookie policy."
        />
        <EmptyState
          title="Authentication required"
          description="Sign in to a demo account in Banking Simulation to issue session cookies and execute live protection probes against Chains 2 and 3."
          icon={<ShieldCheck size={18} weight="regular" />}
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
    <div className="space-y-6">
      <PageHeader
        title="Protection Lab"
        description="Execute isolated tests against each server-validated defense (Chains 2 & 3) and inspect browser-enforced SameSite cookie issuance."
        actions={
          <Link to="/inspector" className="soc-btn soc-btn-secondary no-underline">
            Open Request Inspector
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

      {/* Dedicated Browser-Enforced SameSite Cookie Policy Card */}
      <section className="soc-panel p-5" aria-labelledby="samesite-heading">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Cookie size={18} weight="regular" className="text-[var(--sem-warn-fg)]" />
              <h2 id="samesite-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {sameSiteSpec?.name ?? 'SameSite Cookie Attribute (Strict / Lax / None)'}
              </h2>
              <ClassificationBadge classification="DEFENSE_IN_DEPTH" />
              <Badge tone="muted" mono>
                Browser Cookie Issuance (Set-Cookie)
              </Badge>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              <strong className="text-[var(--text-primary)]">Not an endpoint filter:</strong>{' '}
              SameSite is emitted on <code className="font-mono-tabular text-xs">Set-Cookie: JSESSIONID</code> at
              authentication time and enforced strictly by the victim browser when deciding whether to attach cookies to
              cross-site requests (<code className="font-mono-tabular text-xs">127.0.0.1:5174</code> to{' '}
              <code className="font-mono-tabular text-xs">localhost:5173</code>).
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {sameSiteSpec?.limitations ??
                'Lax still sends cookies on top-level cross-site GET navigations; None provides zero CSRF defense and requires Secure.'}
            </p>
          </div>

          <div className="soc-elevated p-3.5 min-w-[270px] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Active SameSite Policy</span>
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
              <span className="text-[var(--text-muted)]">Target Test Route</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">/api/lab/vulnerable/*</span>
            </div>
            <div className="pt-1.5 flex flex-wrap gap-2">
              <Link to="/tests" className="soc-btn soc-btn-secondary text-xs py-1 px-2.5 no-underline">
                Configure Policy (Admin)
              </Link>
              <Link to="/attack-lab" className="soc-btn soc-btn-primary text-xs py-1 px-2.5 no-underline">
                Test in Attack Lab
              </Link>
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <SkeletonCards count={6} />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left 7 cols: 6 Server-Validated Defenses */}
          <section className="xl:col-span-7 space-y-3" aria-labelledby="server-defenses-heading">
            <div className="flex items-center justify-between">
              <h2 id="server-defenses-heading" className="text-base font-semibold text-[var(--text-primary)]">
                Server-Validated Defense Endpoints (6 Isolated Mechanisms)
              </h2>
              <span className="text-xs text-[var(--text-muted)]">Select a mechanism to probe</span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {serverMechanisms.map((mech) => {
                const selected = activeSpec?.id === mech.id;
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
                        {mech.name}
                      </span>
                      <ClassificationBadge classification={mech.classification} />
                    </div>
                    <p className="mt-2 font-mono-tabular text-xs text-[var(--accent)] break-all">
                      POST {mech.endpoint}
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      {mech.summary}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-xs">
                      <span className="text-[var(--text-muted)]">{mech.enforcementLayer}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right 5 cols: Interactive Probe Runner */}
          <section className="xl:col-span-5 soc-panel p-5 space-y-4 h-fit" aria-labelledby="probe-runner-heading">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="probe-runner-heading" className="text-base font-semibold text-[var(--text-primary)]">
                  Interactive Test Runner
                </h2>
                {activeSpec && <ClassificationBadge classification={activeSpec.classification} />}
              </div>
              {activeSpec && (
                <>
                  <p className="font-mono-tabular text-xs text-[var(--text-muted)] break-all">
                    Target: POST {activeSpec.endpoint}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    <strong className="text-[var(--text-primary)]">Known limitation:</strong>{' '}
                    {activeSpec.limitations}
                  </p>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="probe-from" className="soc-label">
                  Source Account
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
                  Recipient Account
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
                Probe Amount (USD)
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
                  Execute directly against <span className="font-mono-tabular">{activeSpec.endpoint}</span>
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
                        ? 'Running...'
                        : activeSpec.id === 'DOUBLE_SUBMIT_NAIVE'
                          ? 'Run Valid Naive Token'
                          : activeSpec.id === 'DOUBLE_SUBMIT_SIGNED'
                            ? 'Run Valid Signed HMAC'
                            : 'Run Valid Request'}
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
                          {runningScenario === 'missing-token' ? 'Running...' : 'Run Missing Token'}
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
                          {runningScenario === 'invalid-token' ? 'Running...' : 'Run Invalid Token'}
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
                          ? 'Running...'
                          : 'Simulate Cookie Fixation Bypass'}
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
                          ? 'Running...'
                          : 'Test Forged Pair (HMAC Reject)'}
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
                      <span>Test Cross-Site from 127.0.0.1:5174</span>
                    </Link>
                  )}
                </div>

                {(activeSpec.id === 'ORIGIN_VALIDATION' ||
                  activeSpec.id === 'REFERER_VALIDATION' ||
                  activeSpec.id === 'FETCH_METADATA') && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Browsers treat <code className="font-mono-tabular">Origin</code> and{' '}
                    <code className="font-mono-tabular">Sec-Fetch-Site</code> as forbidden headers that same-origin
                    JavaScript cannot forge. Use the cross-site launcher (<code className="font-mono-tabular">127.0.0.1:5174</code>)
                    or Postman to test untrusted, <code className="font-mono-tabular">null</code>, and stripped headers.
                  </p>
                )}

                {lastTokenMeta && (
                  <div className="soc-elevated p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Issued Double-Submit Cookie</span>
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {lastTokenMeta.cookieName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Echo Header</span>
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {lastTokenMeta.headerName}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Latest Probe Evidence */}
            {probeLogs.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Latest Probe Result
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
                      <div>Scenario: {probeLogs[0].scenario}</div>
                      {probeLogs[0].result.data?.transactionId !== undefined && (
                        <div>Transaction ID: #{String(probeLogs[0].result.data.transactionId)}</div>
                      )}
                      {probeLogs[0].result.data?.fromBalanceAfter !== undefined && (
                        <div>
                          Balance After:{' '}
                          {formatCurrency(probeLogs[0].result.data.fromBalanceAfter as number)}
                        </div>
                      )}
                      {probeLogs[0].result.data?.securityEventId !== undefined && (
                        <div>Security Event ID: #{String(probeLogs[0].result.data.securityEventId)}</div>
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
                      'Request rejected by server defense filter.'
                    }
                    correlationId={probeLogs[0].result.error?.correlationId}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Session Probe Execution Table */}
      <section className="soc-panel overflow-hidden" aria-labelledby="probe-history-heading">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 id="probe-history-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Interactive Probe Log (Current Session)
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {probeLogs.length} executed
          </span>
        </div>

        {probeLogs.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No probes executed in this tab yet"
              description="Select any of the 6 server-validated defenses above and run a valid, missing-token, invalid-token, or double-submit probe to verify live HTTP status codes and reason codes."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="soc-table">
              <thead>
                <tr>
                  <th>Mechanism</th>
                  <th>Scenario</th>
                  <th>HTTP Status</th>
                  <th>Decision</th>
                  <th>Reason Code</th>
                  <th>Latency</th>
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

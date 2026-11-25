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
  title: string;
  goal: string;
  routeTo: string;
  routeLabel: string;
}

const WALKTHROUGH_STORAGE_KEY = 'csrf_lab_walkthrough_steps_v1';

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'step-auth-cookie',
    tcRef: 'TC05 / TC10',
    title: 'Authenticate and inspect session cookie attributes',
    goal: 'Sign in as alice on localhost:5173 and confirm JSESSIONID carries HttpOnly and SameSite=Lax with zero raw token persistence.',
    routeTo: '/banking',
    routeLabel: 'Open Banking',
  },
  {
    id: 'step-samesite-lax-get',
    tcRef: 'TC07 / TC08',
    title: 'Demonstrate SameSite=Lax blocking POST while allowing top-level GET',
    goal: 'Launch both form-post (401) and get-nav (200) from 127.0.0.1:5174 against Vulnerable Chain 1 under SameSite=Lax.',
    routeTo: '/attack-lab',
    routeLabel: 'Open Attack Lab',
  },
  {
    id: 'step-cors-simple-fetch',
    tcRef: 'TC07 / TC10',
    title: 'Prove CORS does not prevent simple fetch() CSRF',
    goal: 'Switch SameSite to NONE (re-login alice), run fetch-simple from 127.0.0.1:5174, and verify server state mutated even though JS could not read the response.',
    routeTo: '/attack-lab',
    routeLabel: 'Run Simple fetch()',
  },
  {
    id: 'step-sync-token',
    tcRef: 'TC01–TC04',
    title: 'Verify Synchronizer Token Pattern (valid, missing, invalid)',
    goal: 'Probe Chain 2 (/api/lab/protected/synchronizer/transfer) with valid, missing, and forged tokens and confirm exact 403 reasonCodes.',
    routeTo: '/protection-lab',
    routeLabel: 'Open Protection Lab',
  },
  {
    id: 'step-double-submit',
    tcRef: 'TC11 / TC12',
    title: 'Compare Naive vs. Signed HMAC Double Submit Cookie fixation',
    goal: 'Run Simulate Cookie Fixation Bypass on Naive mode (200 bypass) vs. Test Forged Pair on Signed HMAC mode (403 DOUBLE_SUBMIT_SIGNATURE_INVALID).',
    routeTo: '/protection-lab',
    routeLabel: 'Compare Double Submit',
  },
  {
    id: 'step-headers-fail-closed',
    tcRef: 'TC06 / TC13 / TC14',
    title: 'Inspect Origin, Referer, and Sec-Fetch-Site fail-closed traces',
    goal: 'Verify cross-site Origin (http://127.0.0.1:5174) and Sec-Fetch-Site: cross-site rejections in Request Inspector with zero raw secrets stored.',
    routeTo: '/inspector',
    routeLabel: 'Open Inspector',
  },
  {
    id: 'step-evidence-report',
    tcRef: 'TC01–TC15',
    title: 'Record verification runs and export evaluation evidence',
    goal: 'Link real SecurityEvent IDs to TC01-TC15 and generate a Markdown, JSON, or printable PDF evaluation report.',
    routeTo: '/tests',
    routeLabel: 'Open Tests & Reports',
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
        title="Research & Knowledge Center"
        description="OWASP CSRF Prevention Cheat Sheet & ASVS 5.0 synthesis, 7-defense Production vs. Research evaluation, CORS vs. CSRF, and fail-closed header policies."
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
          {/* OWASP Fundamentals Overview */}
          <section className="soc-panel p-5 space-y-4" aria-labelledby="overview-research-heading">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <BookOpenText size={18} weight="regular" className="text-[var(--accent)]" />
                <h2
                  id="overview-research-heading"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  {topics.overview.title}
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
              {topics.overview.summary}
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

          {/* M07 Advanced: Guided Interactive Lab Walkthrough Checklist */}
          <section className="soc-panel p-5 space-y-4" aria-labelledby="walkthrough-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <ListChecks size={18} weight="regular" className="text-[var(--accent)]" />
                  <h2
                    id="walkthrough-heading"
                    className="text-base font-semibold text-[var(--text-primary)]"
                  >
                    Guided Laboratory Walkthrough Checklist
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Track reproducible live demonstration milestones across M01-M08. Progress is stored locally in your browser.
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
                    <span>Reset</span>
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
              aria-label="Laboratory walkthrough completion"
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
                                checked
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {step.title}
                            </span>
                            <Badge tone="muted" mono>
                              {step.tcRef}
                            </Badge>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">{step.goal}</p>
                        </div>
                      </label>
                      <Link
                        to={step.routeTo}
                        className="soc-btn soc-btn-secondary text-xs py-1 px-2.5 shrink-0 no-underline self-start"
                      >
                        <span>{step.routeLabel}</span>
                        <ArrowRight size={14} weight="regular" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* 7-Defense Research vs. Production Evaluation */}
          <section className="soc-panel overflow-hidden" aria-labelledby="seven-defenses-heading">
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="seven-defenses-heading"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  7-Defense Research vs. Production Classification Matrix
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Explicitly separates OWASP production baselines from defense-in-depth and educational-only comparisons.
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
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {mech.name}
                      </h3>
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
                      <div className="font-semibold text-[var(--sem-allowed-fg)]">Strengths</div>
                      <ul className="space-y-1 pl-4 m-0 text-[var(--text-muted)]">
                        {mech.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="soc-elevated p-3 space-y-1.5">
                      <div className="font-semibold text-[var(--sem-warn-fg)]">
                        Limitations &amp; Bypass Conditions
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
                        Lab Verification Proof:{' '}
                      </span>
                      <span className="text-[var(--text-muted)]">{mech.bypassScenario}</span>
                    </div>
                    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                      <span className="font-semibold text-[var(--text-primary)]">
                        Recommended Guidance:{' '}
                      </span>
                      <span className="text-[var(--text-muted)]">{mech.recommendedUsage}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* CORS vs. CSRF & Fetch API Taxonomy */}
          <section className="soc-panel overflow-hidden" aria-labelledby="cors-heading">
            <div className="border-b border-[var(--border-subtle)] px-5 py-4 space-y-1">
              <h2 id="cors-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {topics.corsVsCsrf.title}
              </h2>
              <p className="max-w-4xl text-xs text-[var(--text-muted)]">
                {topics.corsVsCsrf.summary}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>Browser Attack Vector</th>
                    <th>Content-Type / Headers</th>
                    <th>CORS Preflight?</th>
                    <th>Reaches Vulnerable Server?</th>
                    <th>Attacker Reads Response?</th>
                    <th>Operational Explanation</th>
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
                        <BoolCell value={v.triggersPreflight} positiveMeansSafe />
                      </td>
                      <td>
                        <BoolCell value={v.reachesVulnerableServer} positiveMeansSafe={false} />
                      </td>
                      <td>
                        <BoolCell value={v.attackerReadsResponse} positiveMeansSafe={false} />
                      </td>
                      <td className="max-w-md text-xs text-[var(--text-muted)]">{v.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Missing-Header & Origin: null Fail-Closed Policy */}
          <section className="soc-panel overflow-hidden" aria-labelledby="missing-header-heading">
            <div className="border-b border-[var(--border-subtle)] px-5 py-4 space-y-1">
              <div className="flex items-center gap-2">
                <Warning size={18} weight="regular" className="text-[var(--sem-warn-fg)]" />
                <h2
                  id="missing-header-heading"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  {topics.missingHeaderPolicy.title}
                </h2>
              </div>
              <p className="max-w-4xl text-xs text-[var(--text-muted)]">
                {topics.missingHeaderPolicy.summary}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="soc-table">
                <thead>
                  <tr>
                    <th>HTTP Header</th>
                    <th>Default Policy</th>
                    <th>Fallback / Research Policy</th>
                    <th>Security Rationale</th>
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
}: {
  value: boolean;
  positiveMeansSafe: boolean;
}) {
  const isRisky = positiveMeansSafe ? !value : value;
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold ${
        isRisky ? 'text-[var(--sem-danger-fg)]' : 'text-[var(--sem-allowed-fg)]'
      }`}
    >
      {value ? <Check size={14} weight="regular" /> : <X size={14} weight="regular" />}
      {value ? 'Yes' : 'No'}
    </span>
  );
}

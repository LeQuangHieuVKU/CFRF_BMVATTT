import { useCallback, useEffect, useState } from 'react';
import {
  BookOpenText,
  Check,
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

export function ResearchPage() {
  const [topics, setTopics] = useState<ResearchTopicsDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const loadTopics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ResearchTopicsDto>('/api/research/topics');
      setTopics(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: 'Failed to load research curriculum.' }),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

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

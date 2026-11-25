import type { ReactNode } from 'react';
import { WarningCircle, Info } from '@phosphor-icons/react';

export type BadgeTone = 'allowed' | 'warn' | 'danger' | 'muted' | 'accent';

const TONE_STYLES: Record<BadgeTone, string> = {
  allowed:
    'bg-[var(--sem-allowed-bg)] text-[var(--sem-allowed-fg)] border-[var(--sem-allowed-border)]',
  warn: 'bg-[var(--sem-warn-bg)] text-[var(--sem-warn-fg)] border-[var(--sem-warn-border)]',
  danger:
    'bg-[var(--sem-danger-bg)] text-[var(--sem-danger-fg)] border-[var(--sem-danger-border)]',
  muted:
    'bg-[var(--sem-muted-bg)] text-[var(--sem-muted-fg)] border-[var(--sem-muted-border)]',
  accent:
    'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30',
};

export function Badge({
  tone = 'muted',
  mono = false,
  children,
}: {
  tone?: BadgeTone;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium leading-tight whitespace-nowrap ${
        TONE_STYLES[tone]
      } ${mono ? 'font-mono-tabular' : ''}`}
    >
      {children}
    </span>
  );
}

export function ClassificationBadge({
  classification,
}: {
  classification: string;
}) {
  switch (classification) {
    case 'PRODUCTION_RECOMMENDED':
      return (
        <Badge tone="allowed" mono>
          PRODUCTION_RECOMMENDED
        </Badge>
      );
    case 'DEFENSE_IN_DEPTH':
      return (
        <Badge tone="warn" mono>
          DEFENSE_IN_DEPTH
        </Badge>
      );
    case 'RESEARCH_ANTI_PATTERN':
      return (
        <Badge tone="danger" mono>
          RESEARCH_ANTI_PATTERN
        </Badge>
      );
    default:
      return (
        <Badge tone="muted" mono>
          {classification || 'RESEARCH_COMPARISON_ONLY'}
        </Badge>
      );
  }
}

export function DecisionBadge({ decision }: { decision: string }) {
  const upper = (decision || '').toUpperCase();
  if (upper === 'ALLOWED' || upper === 'PASS' || upper === 'BLOCKED') {
    return (
      <Badge tone="allowed" mono>
        {upper}
      </Badge>
    );
  }
  if (upper === 'REJECTED' || upper === 'EXPLOITED' || upper === 'FAIL' || upper === 'VULNERABLE') {
    return (
      <Badge tone="danger" mono>
        {upper}
      </Badge>
    );
  }
  if (upper === 'PENDING' || upper === 'IN_PROGRESS') {
    return (
      <Badge tone="warn" mono>
        {upper}
      </Badge>
    );
  }
  return (
    <Badge tone="muted" mono>
      {upper || 'UNKNOWN'}
    </Badge>
  );
}

export function HttpStatusBadge({ status }: { status: number }) {
  const tone: BadgeTone =
    status >= 200 && status < 300
      ? 'allowed'
      : status >= 400
        ? 'danger'
        : 'warn';
  return (
    <Badge tone={tone} mono>
      {status}
    </Badge>
  );
}

export function ErrorBanner({
  status,
  reasonCode,
  message,
  correlationId,
}: {
  status?: number;
  reasonCode?: string;
  message: string;
  correlationId?: string;
}) {
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--sem-danger-border)] bg-[var(--sem-danger-bg)] px-3.5 py-3 text-sm text-[var(--sem-danger-fg)]"
    >
      <div className="flex items-start gap-2.5">
        <WarningCircle size={18} weight="regular" className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {status !== undefined && status > 0 && (
              <span className="font-mono-tabular rounded bg-black/20 px-1.5 py-0.5 text-xs font-semibold">
                HTTP {status}
              </span>
            )}
            {reasonCode && (
              <span className="font-mono-tabular text-xs font-semibold">
                {reasonCode}
              </span>
            )}
          </div>
          <p className="text-[var(--text-primary)]">{message}</p>
          {correlationId && (
            <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
              Correlation ID: {correlationId}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start justify-center gap-2.5 rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-5 py-8">
      <div className="flex items-center gap-2 text-[var(--text-muted)]">
        {icon ?? <Info size={18} weight="regular" />}
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          {title}
        </h3>
      </div>
      <p className="max-w-xl text-sm text-[var(--text-muted)]">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">{description}</p>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 p-4" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-12 gap-3">
          <div className="soc-skeleton col-span-2 h-5" />
          <div className="soc-skeleton col-span-4 h-5" />
          <div className="soc-skeleton col-span-3 h-5" />
          <div className="soc-skeleton col-span-3 h-5" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
      aria-busy="true"
      aria-label="Loading metrics"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="soc-panel p-4 space-y-2.5">
          <div className="soc-skeleton h-4 w-28" />
          <div className="soc-skeleton h-7 w-20" />
          <div className="soc-skeleton h-3.5 w-40" />
        </div>
      ))}
    </div>
  );
}

export function formatCurrency(
  amount: number | string | null | undefined,
  currency = 'USD',
): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (Number.isNaN(num)) return String(amount);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

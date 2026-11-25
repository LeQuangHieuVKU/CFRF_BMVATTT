import type {
  CookiePolicyDto,
  ModeComparisonDto,
  MonitoringSummaryDto,
  TestCaseWithLatestRunDto,
  TestRunDto,
} from '../types/api';

function esc(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export interface PrintableReportPayload {
  generatedAt: string;
  generatedBy: string;
  cookiePolicy: CookiePolicyDto | null;
  summary: MonitoringSummaryDto | null;
  comparison: ModeComparisonDto[];
  cases: TestCaseWithLatestRunDto[];
  runs: TestRunDto[];
}

export function buildPrintableHtmlReport(data: PrintableReportPayload): string {
  const passed = data.cases.filter((c) => c.latestStatus === 'PASS').length;
  const failed = data.cases.filter((c) => c.latestStatus === 'FAIL').length;
  const notRun = data.cases.filter((c) => c.latestStatus === 'NOT_RUN').length;

  const caseRows = data.cases
    .map(
      (tc) => `<tr>
        <td class="mono bold">${esc(tc.testId)}</td>
        <td class="mono">${esc(tc.category)}</td>
        <td><strong>${esc(tc.title)}</strong><div class="muted">${esc(tc.objective)}</div></td>
        <td class="mono">${tc.expectedHttpStatus} ${esc(tc.expectedDecision)}</td>
        <td class="mono status-${tc.latestStatus.toLowerCase()}">${esc(tc.latestStatus)}</td>
        <td class="mono">${tc.latestActualHttpStatus !== null ? tc.latestActualHttpStatus : '—'}</td>
        <td class="mono">${tc.latestSecurityEventId !== null ? `#${tc.latestSecurityEventId}` : '—'}</td>
      </tr>`,
    )
    .join('\n');

  const comparisonRows = data.comparison
    .map(
      (row) => `<tr>
        <td class="mono bold">${esc(row.mode)}</td>
        <td class="mono num">${row.total}</td>
        <td class="mono num">${row.allowed}</td>
        <td class="mono num">${row.rejected}</td>
        <td class="mono num">${row.exploitedSimulations}</td>
        <td class="mono num">${row.blockedSimulations}</td>
      </tr>`,
    )
    .join('\n');

  const runRows =
    data.runs.length === 0
      ? `<tr><td colspan="7" class="muted">No manual or linked verification runs recorded in security_test_runs yet.</td></tr>`
      : data.runs
          .map(
            (r) => `<tr>
              <td class="mono">#${r.id}</td>
              <td class="mono bold">${esc(r.testId)}</td>
              <td class="mono status-${r.status.toLowerCase()}">${esc(r.status)}</td>
              <td class="mono">${r.actualHttpStatus}</td>
              <td class="mono">${r.securityEventId !== null ? `#${r.securityEventId}` : '—'}</td>
              <td>${esc(r.browserEnvironment)}</td>
              <td>${esc(r.evidenceNotes)}</td>
            </tr>`,
          )
          .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CSRF Security Lab — Verification &amp; Evaluation Report</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      font-family: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
      color: #111827;
      background: #ffffff;
      line-height: 1.5;
      font-size: 13px;
    }
    .header {
      border-bottom: 2px solid #111827;
      padding-bottom: 14px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; }
    h2 { margin: 24px 0 10px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.04em; color: #1f2937; border-bottom: 1px solid #d1d5db; padding-bottom: 4px; }
    .meta { font-size: 12px; color: #4b5563; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0; }
    .kpi { border: 1px solid #d1d5db; border-radius: 6px; padding: 10px 12px; background: #f9fafb; }
    .kpi-label { font-size: 11px; color: #4b5563; }
    .kpi-val { font-size: 18px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #d1d5db; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #f3f4f6; font-size: 11px; font-weight: 600; color: #374151; }
    .mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; font-size: 11.5px; }
    .bold { font-weight: 600; }
    .num { text-align: right; }
    .muted { color: #6b7280; font-size: 11.5px; margin-top: 2px; }
    .status-pass { color: #15803d; font-weight: 700; }
    .status-fail { color: #b91c1c; font-weight: 700; }
    .status-not_run, .status-blocked, .status-skipped { color: #4b5563; }
    .print-bar { margin-bottom: 16px; display: flex; gap: 10px; }
    .print-btn { padding: 8px 14px; border: 1px solid #1f2937; background: #111827; color: #fff; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .notice { border: 1px solid #e5e7eb; background: #f9fafb; padding: 10px 12px; border-radius: 6px; font-size: 12px; color: #374151; margin-top: 20px; }
    @media print {
      body { padding: 0; }
      .print-bar { display: none; }
      h2 { page-break-after: avoid; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <header class="header">
    <div>
      <h1>CSRF Security Lab — Security Evaluation &amp; Test Report</h1>
      <div class="meta">Authentic database-backed evidence report (zero fabricated telemetry, zero logged raw secrets/fingerprints)</div>
    </div>
    <div class="meta mono" style="text-align:right">
      <div>Generated: ${esc(data.generatedAt)}</div>
      <div>Operator: ${esc(data.generatedBy)}</div>
      <div>Active SameSite: ${esc(data.cookiePolicy?.configuredSameSite ?? 'Lax')}</div>
    </div>
  </header>

  <h2>1. Executive Telemetry Summary (Real Recorded Events)</h2>
  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-label">Total Recorded HTTP Events</div><div class="kpi-val mono">${data.summary?.totalRequests ?? 0}</div></div>
    <div class="kpi"><div class="kpi-label">Accepted / Rejected</div><div class="kpi-val mono">${data.summary?.acceptedRequests ?? 0} / ${data.summary?.rejectedRequests ?? 0}</div></div>
    <div class="kpi"><div class="kpi-label">Missing / Invalid Tokens</div><div class="kpi-val mono">${data.summary?.missingTokenCount ?? 0} / ${data.summary?.invalidOrMismatchedTokenCount ?? 0}</div></div>
    <div class="kpi"><div class="kpi-label">Catalog Pass / Fail / Pending</div><div class="kpi-val mono">${passed} / ${failed} / ${notRun}</div></div>
  </div>

  <h2>2. Vulnerable vs. Protected Mode Comparison</h2>
  <table>
    <thead>
      <tr>
        <th>Protection Mode</th>
        <th class="num">Total Events</th>
        <th class="num">Allowed</th>
        <th class="num">Rejected</th>
        <th class="num">Exploited Sims</th>
        <th class="num">Blocked Sims</th>
      </tr>
    </thead>
    <tbody>
      ${comparisonRows}
    </tbody>
  </table>

  <h2>3. Formal Security Test Catalog (TC01–TC15)</h2>
  <table>
    <thead>
      <tr>
        <th>Test ID</th>
        <th>Category</th>
        <th>Title &amp; Objective</th>
        <th>Expected</th>
        <th>Latest Status</th>
        <th>Actual HTTP</th>
        <th>Event ID</th>
      </tr>
    </thead>
    <tbody>
      ${caseRows}
    </tbody>
  </table>

  <h2>4. Recorded Verification Runs</h2>
  <table>
    <thead>
      <tr>
        <th>Run</th>
        <th>Test ID</th>
        <th>Status</th>
        <th>HTTP</th>
        <th>Event ID</th>
        <th>Environment</th>
        <th>Evidence Notes</th>
      </tr>
    </thead>
    <tbody>
      ${runRows}
    </tbody>
  </table>

  <div class="notice">
    <strong>Security Logging Hygiene Statement:</strong> All telemetry aggregated in this report originates from <code>security_events</code>,
    which persists only boolean presence flags (<code>session_cookie_present</code>, <code>csrf_cookie_present</code>, <code>csrf_token_submitted</code>)
    and safe HTTP metadata. No raw passwords, session IDs, CSRF tokens, or derived cryptographic fingerprints are stored or exported.
  </div>
</body>
</html>`;
}

export function openPrintableReport(data: PrintableReportPayload): void {
  const html = buildPrintableHtmlReport(data);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const popup = window.open(url, '_blank', 'noopener');
  if (!popup) {
    const a = document.createElement('a');
    a.href = url;
    a.download = 'csrf-security-lab-report.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

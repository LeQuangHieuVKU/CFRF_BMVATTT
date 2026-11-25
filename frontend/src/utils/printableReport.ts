import type { Language } from '../context/useI18n';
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
  lang?: Language;
  generatedAt: string;
  generatedBy: string;
  cookiePolicy: CookiePolicyDto | null;
  summary: MonitoringSummaryDto | null;
  comparison: ModeComparisonDto[];
  cases: TestCaseWithLatestRunDto[];
  runs: TestRunDto[];
}

export function buildPrintableHtmlReport(data: PrintableReportPayload): string {
  const isVi = data.lang === 'vi';
  const tr = (en: string, vi: string) => (isVi ? vi : en);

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
      ? `<tr><td colspan="7" class="muted">${tr(
          'No manual or linked verification runs recorded in security_test_runs yet.',
          'Chưa có lượt kiểm thử nào được ghi nhận trong bảng security_test_runs.',
        )}</td></tr>`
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
<html lang="${isVi ? 'vi' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${tr('CSRF Security Lab — Verification & Evaluation Report', 'CSRF Security Lab — Báo cáo Kiểm thử & Đánh giá Bảo mật')}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      font-family: 'IBM Plex Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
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
    <button class="print-btn" onclick="window.print()">${tr('Print / Save as PDF', 'In / Lưu thành PDF')}</button>
  </div>

  <header class="header">
    <div>
      <h1>${tr('CSRF Security Lab — Security Evaluation & Test Report', 'CSRF Security Lab — Báo cáo Kiểm thử & Đánh giá Bảo mật')}</h1>
      <div class="meta">${tr(
        'Authentic database-backed evidence report (zero fabricated telemetry, zero logged raw secrets/fingerprints)',
        'Báo cáo bằng chứng thực tế từ cơ sở dữ liệu (không dữ liệu giả lập, tuyệt đối không lưu/xuất secret hay fingerprint)',
      )}</div>
    </div>
    <div class="meta mono" style="text-align:right">
      <div>${tr('Generated:', 'Thời gian tạo:')} ${esc(data.generatedAt)}</div>
      <div>${tr('Operator:', 'Người thực hiện:')} ${esc(data.generatedBy)}</div>
      <div>${tr('Active SameSite:', 'Chế độ SameSite:')} ${esc(data.cookiePolicy?.configuredSameSite ?? 'Lax')}</div>
    </div>
  </header>

  <h2>${tr('1. Executive Telemetry Summary (Real Recorded Events)', '1. Tổng hợp Dữ liệu Giám sát (Sự kiện thực tế)')}</h2>
  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-label">${tr('Total Recorded HTTP Events', 'Tổng sự kiện HTTP đã ghi')}</div><div class="kpi-val mono">${data.summary?.totalRequests ?? 0}</div></div>
    <div class="kpi"><div class="kpi-label">${tr('Accepted / Rejected', 'Cho phép / Bị chặn')}</div><div class="kpi-val mono">${data.summary?.acceptedRequests ?? 0} / ${data.summary?.rejectedRequests ?? 0}</div></div>
    <div class="kpi"><div class="kpi-label">${tr('Missing / Invalid Tokens', 'Thiếu / Sai Token')}</div><div class="kpi-val mono">${data.summary?.missingTokenCount ?? 0} / ${data.summary?.invalidOrMismatchedTokenCount ?? 0}</div></div>
    <div class="kpi"><div class="kpi-label">${tr('Catalog Pass / Fail / Pending', 'Đạt / Lỗi / Chưa chạy')}</div><div class="kpi-val mono">${passed} / ${failed} / ${notRun}</div></div>
  </div>

  <h2>${tr('2. Vulnerable vs. Protected Mode Comparison', '2. So sánh Chế độ Lỗ hổng vs. Phòng thủ')}</h2>
  <table>
    <thead>
      <tr>
        <th>${tr('Protection Mode', 'Chế độ phòng thủ')}</th>
        <th class="num">${tr('Total Events', 'Tổng sự kiện')}</th>
        <th class="num">${tr('Allowed', 'Cho phép')}</th>
        <th class="num">${tr('Rejected', 'Bị chặn')}</th>
        <th class="num">${tr('Exploited Sims', 'Bị hack')}</th>
        <th class="num">${tr('Blocked Sims', 'Đã chặn')}</th>
      </tr>
    </thead>
    <tbody>
      ${comparisonRows}
    </tbody>
  </table>

  <h2>${tr('3. Formal Security Test Catalog (TC01–TC15)', '3. Danh mục Ca kiểm thử Bảo mật (TC01–TC15)')}</h2>
  <table>
    <thead>
      <tr>
        <th>Test ID</th>
        <th>${tr('Category', 'Nhóm')}</th>
        <th>${tr('Title & Objective', 'Tên & Mục tiêu')}</th>
        <th>${tr('Expected', 'Kỳ vọng')}</th>
        <th>${tr('Latest Status', 'Trạng thái')}</th>
        <th>${tr('Actual HTTP', 'HTTP thực tế')}</th>
        <th>Event ID</th>
      </tr>
    </thead>
    <tbody>
      ${caseRows}
    </tbody>
  </table>

  <h2>${tr('4. Recorded Verification Runs', '4. Lịch sử Các lượt Kiểm thử Đã ghi nhận')}</h2>
  <table>
    <thead>
      <tr>
        <th>${tr('Run', 'Lượt')}</th>
        <th>Test ID</th>
        <th>${tr('Status', 'Trạng thái')}</th>
        <th>HTTP</th>
        <th>Event ID</th>
        <th>${tr('Environment', 'Môi trường')}</th>
        <th>${tr('Evidence Notes', 'Ghi chú bằng chứng')}</th>
      </tr>
    </thead>
    <tbody>
      ${runRows}
    </tbody>
  </table>

  <div class="notice">
    <strong>${tr('Security Logging Hygiene Statement:', 'Cam kết Vệ sinh Ghi nhật ký Bảo mật:')}</strong>
    ${tr(
      'All telemetry aggregated in this report originates from <code>security_events</code>, which persists only boolean presence flags (<code>session_cookie_present</code>, <code>csrf_cookie_present</code>, <code>csrf_token_submitted</code>) and safe HTTP metadata. No raw passwords, session IDs, CSRF tokens, or derived cryptographic fingerprints are stored or exported.',
      'Toàn bộ số liệu trong báo cáo được tổng hợp trực tiếp từ bảng <code>security_events</code>, chỉ lưu cờ hiện diện boolean (<code>session_cookie_present</code>, <code>csrf_cookie_present</code>, <code>csrf_token_submitted</code>) và metadata HTTP an toàn. Tuyệt đối không lưu trữ hay xuất mật khẩu, mã phiên, CSRF token thô hoặc fingerprint dẫn xuất.',
    )}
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

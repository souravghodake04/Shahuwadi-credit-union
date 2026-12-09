import { SOCIETIES, type PatsansthaRow, type SocietyDef } from '../types/patsanstha';
import { formatINR } from './formatters';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printHtmlAsPdf(title: string, bodyHtml: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!doc || !win) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html lang="mr">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(title)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    <style>
      @page {
        size: A4 portrait;
        margin: 15mm 14mm;
      }
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body {
        font-family: 'Noto Sans Devanagari', 'Nirmala UI', 'Mangal', system-ui, sans-serif;
        color: #111111;
        margin: 0;
        padding: 0;
        background: #ffffff;
        line-height: 1.5;
        font-size: 14px;
      }
      .page-wrap {
        width: 100%;
      }
      .doc-header {
        text-align: center;
        border-bottom: 2px solid #111111;
        padding-bottom: 12px;
        margin-bottom: 14px;
      }
      .doc-header h1 {
        margin: 0;
        font-size: 26px;
        font-weight: 800;
        color: #000000;
      }
      .doc-header .subtitle {
        margin: 5px 0 0;
        font-size: 16px;
        font-weight: 700;
        color: #111111;
      }
      .doc-header .month-badge {
        display: inline-block;
        margin-top: 6px;
        padding: 3px 12px;
        border: 1.5px solid #111111;
        font-size: 14px;
        font-weight: 700;
        color: #000000;
        background: #f5f5f5;
      }
      .meta-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 14px;
        color: #111111;
        margin-bottom: 14px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 14px;
      }
      thead {
        display: table-header-group;
      }
      tfoot {
        display: table-row-group;
      }
      tr {
        page-break-inside: avoid;
        break-inside: avoid;
      }
      th, td {
        border: 1px solid #222222;
        padding: 9px 11px;
        vertical-align: middle;
      }
      th {
        background: #f2f2f2;
        color: #000000;
        font-weight: 800;
        font-size: 14px;
        text-align: left;
        border-bottom: 2px solid #111111;
      }
      th.center, td.center { text-align: center; }
      th.right, td.right { text-align: right; }
      tbody tr:nth-child(even) {
        background: #fafafa;
      }
      .amount {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      tfoot td {
        background: #f2f2f2;
        color: #000000;
        font-weight: 800;
        font-size: 16px;
        border-top: 2px solid #111111;
      }
      .sign-footer {
        margin-top: 48px;
        padding-top: 14px;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        font-size: 14px;
        color: #111111;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .sign-box {
        text-align: center;
        min-width: 185px;
      }
      .sign-line {
        border-top: 1.5px solid #111111;
        margin-bottom: 6px;
        width: 100%;
      }
    </style>
  </head>
  <body>
    <div class="page-wrap">
      ${bodyHtml}
    </div>
  </body>
</html>`);
  doc.close();

  let printed = false;
  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  win.onafterprint = cleanup;

  const triggerPrint = async () => {
    if (printed) return;
    printed = true;
    try {
      if (doc.fonts?.ready) {
        await Promise.race([
          doc.fonts.ready,
          new Promise((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      }
    } catch {
      // proceed with system Devanagari font if fonts API is unavailable
    }
    win.focus();
    win.print();
    window.setTimeout(cleanup, 60000);
  };

  if (doc.readyState === 'complete') {
    window.setTimeout(() => void triggerPrint(), 150);
  } else {
    iframe.onload = () => window.setTimeout(() => void triggerPrint(), 150);
  }
}

/**
 * Generates a neat, black-and-white PDF containing the total amount for all 9 societies.
 */
export function exportAllSocietiesTotalsPdf(
  rows: PatsansthaRow[],
  _sheetTitle = 'शाहूवाडी पतसंस्था कपात',
  monthYearLabel = 'जून २०२५'
) {
  const mainTitle = 'शाहूवाडी पतसंस्था कपात';
  const teacherRows = rows.filter((r) => r.kind === 'teacher');
  const societyTotals = SOCIETIES.map((soc, idx) => {
    const members = teacherRows.filter((r) => (r.deductions[soc.index] ?? 0) > 0);
    const total = members.reduce(
      (acc, r) => acc + (r.deductions[soc.index] ?? 0),
      0
    );
    return {
      serial: idx + 1,
      name: soc.name,
      memberCount: members.length,
      total,
    };
  });

  const grandTotal = societyTotals.reduce((acc, s) => acc + s.total, 0);

  const rowsHtml = societyTotals
    .map(
      (s) => `
      <tr>
        <td class="center">${s.serial}</td>
        <td>${escapeHtml(s.name)}</td>
        <td class="center amount">${s.memberCount}</td>
        <td class="right amount">${escapeHtml(formatINR(s.total))}</td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="doc-header">
      <h1>${escapeHtml(mainTitle)}</h1>
      <p class="subtitle">सर्व ९ पतसंस्था — एकूण रक्कम अहवाल</p>
    </div>
    <div class="meta-bar">
      <span>अहवाल प्रकार: एकत्रित सारांश</span>
      <span>महिना व वर्ष: <strong>${escapeHtml(monthYearLabel)}</strong></span>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width: 60px;">अ नं</th>
          <th>पतसंस्थेचे नाव</th>
          <th class="center" style="width: 120px;">सभासद संख्या</th>
          <th class="right" style="width: 185px;">एकूण रक्कम (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3">एकूण रक्कम (GRAND TOTAL)</td>
          <td class="right amount">${escapeHtml(formatINR(grandTotal))}</td>
        </tr>
      </tfoot>
    </table>
    <div class="sign-footer">
      <span>महिना व वर्ष: ${escapeHtml(monthYearLabel)}</span>
      <div class="sign-box">
        <div class="sign-line"></div>
        <span>स्वाक्षरी / शिक्का</span>
      </div>
    </div>
  `;

  printHtmlAsPdf(`${mainTitle} - ${monthYearLabel}`, bodyHtml);
}

/**
 * Generates a neat, black-and-white PDF for a single credit society,
 * listing every teacher's name, school/kendra, amount, and the grand total.
 */
export function exportSingleSocietyTotalPdf(
  society: SocietyDef,
  rows: PatsansthaRow[],
  _sheetTitle = 'शाहूवाडी पतसंस्था कपात',
  monthYearLabel = 'जून २०२५'
) {
  const mainTitle = 'शाहूवाडी पतसंस्था कपात';
  const teacherRows = rows.filter(
    (r) => r.kind === 'teacher' && (r.deductions[society.index] ?? 0) > 0
  );
  const totalAmount = teacherRows.reduce(
    (acc, r) => acc + (r.deductions[society.index] ?? 0),
    0
  );

  const rowsHtml =
    teacherRows.length === 0
      ? `<tr>
          <td colspan="5" class="center" style="padding: 20px; color: #555555;">
            या पतसंस्थेसाठी अद्याप कोणत्याही शिक्षकाची कपात रक्कम नोंदवलेली नाही.
          </td>
        </tr>`
      : teacherRows
          .map(
            (r, idx) => `
        <tr>
          <td class="center">${escapeHtml(r.serialNo || String(idx + 1))}</td>
          <td>${escapeHtml(r.kendra || '—')}</td>
          <td>${escapeHtml(r.schoolOrKendra || '—')}</td>
          <td style="font-weight: 700;">${escapeHtml(r.teacherName || '—')}</td>
          <td class="right amount">${escapeHtml(
            formatINR(r.deductions[society.index] ?? 0)
          )}</td>
        </tr>`
          )
          .join('');

  const bodyHtml = `
    <div class="doc-header">
      <h1>${escapeHtml(mainTitle)}</h1>
      <p class="subtitle">${escapeHtml(society.name)} — कपात तपशील अहवाल</p>
    </div>
    <div class="meta-bar">
      <span>एकूण सभासद शिक्षक: <strong>${teacherRows.length}</strong></span>
      <span>महिना व वर्ष: <strong>${escapeHtml(monthYearLabel)}</strong></span>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width: 58px;">अ नं</th>
          <th style="width: 120px;">केंद्र</th>
          <th>शाळेचे नाव</th>
          <th>शिक्षकाचे नाव</th>
          <th class="right" style="width: 145px;">कपात रक्कम (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="4">एकूण कपात रक्कम (GRAND TOTAL)</td>
          <td class="right amount">${escapeHtml(formatINR(totalAmount))}</td>
        </tr>
      </tfoot>
    </table>
    <div class="sign-footer">
      <span>महिना व वर्ष: ${escapeHtml(monthYearLabel)}</span>
      <div class="sign-box">
        <div class="sign-line"></div>
        <span>स्वाक्षरी / शिक्का</span>
      </div>
    </div>
  `;

  printHtmlAsPdf(`${mainTitle} - ${society.name} (${monthYearLabel})`, bodyHtml);
}

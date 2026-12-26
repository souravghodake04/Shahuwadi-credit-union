import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { SOCIETIES, type PatsansthaRow, type SocietyDef } from '../types/patsanstha';
import { cleanKendraName, formatINR, formatMarathiAmountInWords, formatNumberIN, normalizeKendraKey, toMarathiDigits } from './formatters';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizePdfFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'report';
}

function buildPdfHtml(
  title: string,
  bodyHtml: string,
  pageWidthPx = 760
): string {
  return `<!doctype html>
<html lang="mr">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(title)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    <style>
      * {
        box-sizing: border-box;
      }
      html, body {
        margin: 0;
        padding: 0;
        width: ${pageWidthPx}px;
        background: #ffffff;
        color: #111111;
        font-family: 'Noto Sans Devanagari', 'Nirmala UI', 'Mangal', system-ui, sans-serif;
        line-height: 1.45;
        font-size: 12.5px;
      }
      .page-wrap {
        width: 100%;
        padding: 0;
        background: #ffffff;
      }
      .doc-header {
        text-align: center;
        border-bottom: 1.5px solid #111111;
        padding: 4px 0 14px;
        margin-bottom: 12px;
      }
      .doc-header h1 {
        margin: 0 0 6px;
        font-size: 21px;
        font-weight: 800;
        color: #000000;
        line-height: 1.35;
      }
      .doc-header .subtitle {
        margin: 0;
        font-size: 14.5px;
        font-weight: 700;
        color: #222222;
        line-height: 1.4;
      }
      .meta-bar {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 28px;
        font-size: 13px;
        line-height: 1.4;
        color: #111111;
        padding: 2px 0 4px;
        margin-bottom: 12px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12.5px;
      }
      th, td {
        border: 1px solid #222222;
        padding: 7px 8px 10px 8px;
        line-height: 1.38;
        vertical-align: middle;
        text-align: left;
      }
      th {
        background: #ebebeb;
        color: #000000;
        font-weight: 800;
        font-size: 12.5px;
        text-align: left;
        white-space: nowrap;
        border-bottom: 2px solid #111111;
      }
      th.center, td.center { text-align: center !important; }
      th.right, td.right { text-align: right !important; }
      .doc-header *, .meta-bar * { text-align: center !important; }
      tbody tr:nth-child(even) {
        background: #fafafa;
      }
      .amount {
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      tfoot td {
        background: #f2f2f2;
        color: #000000;
        font-weight: 800;
        font-size: 13.5px;
        border-top: 2px solid #111111;
      }
      .sign-footer {
        margin-top: 22px;
        padding-top: 8px;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        font-size: 13px;
        color: #111111;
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
</html>`;
}

function showPdfPreviewModal(defaultName: string, pdfBlob: Blob) {
  const blobUrl = URL.createObjectURL(pdfBlob);
  const sizeKb = Math.max(1, Math.round(pdfBlob.size / 1024));
  const sizeLabel =
    sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${sizeKb} KB`;

  document.getElementById('pdf-preview-modal-root')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'pdf-preview-modal-root';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,0.75);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Noto Sans Devanagari",system-ui,sans-serif;';

  const dialog = document.createElement('div');
  dialog.style.cssText =
    'background:#ffffff;border-radius:20px;width:100%;max-width:940px;height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 50px -12px rgba(0,0,0,0.45);border:1px solid #e2e8f0;';

  const header = document.createElement('div');
  header.style.cssText =
    'padding:14px 20px;background:linear-gradient(90deg,#020617,#0f172a,#172554);color:#ffffff;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;';

  const titleWrap = document.createElement('div');
  titleWrap.style.cssText = 'min-width:0;';
  titleWrap.innerHTML = `
    <div style="font-size:11px;font-weight:700;color:#67e8f9;text-transform:uppercase;letter-spacing:0.04em;">PDF प्रिव्ह्यू (Preview) • ${escapeHtml(sizeLabel)}</div>
    <div style="font-size:16px;font-weight:800;color:#ffffff;margin-top:2px;">${escapeHtml(defaultName)}.pdf</div>
  `;

  const actionsWrap = document.createElement('div');
  actionsWrap.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.value = defaultName;
  nameInput.title = 'PDF फाइलचे नाव';
  nameInput.style.cssText =
    'padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.25);background:rgba(255,255,255,0.12);color:#ffffff;font-size:12px;font-weight:700;outline:none;min-width:210px;';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.textContent = 'PDF सेव्ह / डाउनलोड करा';
  saveBtn.style.cssText =
    'padding:8px 16px;border-radius:10px;border:0;background:#059669;color:#ffffff;font-size:12px;font-weight:800;cursor:pointer;';
  saveBtn.onmouseenter = () => {
    saveBtn.style.background = '#10b981';
  };
  saveBtn.onmouseleave = () => {
    saveBtn.style.background = '#059669';
  };
  saveBtn.onclick = () => {
    const chosenName = sanitizePdfFilename(nameInput.value || defaultName);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${chosenName}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = 'बंद करा ✕';
  closeBtn.style.cssText =
    'padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#e2e8f0;font-size:12px;font-weight:700;cursor:pointer;';
  const closeModal = () => {
    URL.revokeObjectURL(blobUrl);
    overlay.remove();
    document.removeEventListener('keydown', onKeyDown);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onKeyDown);
  closeBtn.onclick = closeModal;
  overlay.onclick = (e) => {
    if (e.target === overlay) closeModal();
  };

  actionsWrap.appendChild(nameInput);
  actionsWrap.appendChild(saveBtn);
  actionsWrap.appendChild(closeBtn);
  header.appendChild(titleWrap);
  header.appendChild(actionsWrap);

  const viewer = document.createElement('iframe');
  viewer.src = blobUrl;
  viewer.title = defaultName;
  viewer.style.cssText = 'flex:1;width:100%;border:0;background:#e2e8f0;';

  dialog.appendChild(header);
  dialog.appendChild(viewer);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}

/**
 * Converts a rendered canvas to a crisp grayscale JPEG data URL so black-and-white
 * text PDFs stay in KB without subpixel color fringes.
 */
function canvasToCompactGrayscaleJpeg(
  canvas: HTMLCanvasElement,
  quality = 0.68
): string {
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  return canvas.toDataURL('image/jpeg', quality);
}

async function downloadHtmlAsPdf(
  title: string,
  bodyHtml: string,
  orientation: 'portrait' | 'landscape' = 'portrait'
): Promise<void> {
  const safeName = sanitizePdfFilename(title);
  const pageWidthPx = orientation === 'landscape' ? 1122 : 794;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${pageWidthPx}px`;
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  try {
    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!doc || !win) {
      cleanup();
      return;
    }

    doc.open();
    doc.write(buildPdfHtml(safeName, bodyHtml, pageWidthPx));
    doc.close();

    // Wait for document + Devanagari web font
    await new Promise<void>((resolve) => {
      if (doc.readyState === 'complete') {
        resolve();
      } else {
        iframe.onload = () => resolve();
        window.setTimeout(resolve, 1000);
      }
    });

    try {
      if (doc.fonts?.ready) {
        await Promise.race([
          doc.fonts.ready,
          new Promise((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      }
    } catch {
      // proceed with fallback system Devanagari font
    }

    await new Promise((resolve) => window.setTimeout(resolve, 80));

    const target = doc.querySelector('.page-wrap') as HTMLElement | null;
    if (!target) {
      cleanup();
      return;
    }

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageW = orientation === 'landscape' ? 297 : 210;
    const pageH = orientation === 'landscape' ? 210 : 297;
    const marginX = 10;
    const marginY = 8;
    const contentWidth = pageW - marginX * 2;
    const usableHeight = pageH - marginY * 2;
    const maxPageDomHeight = (usableHeight / contentWidth) * pageWidthPx;

    const table = target.querySelector('table');
    const tbody = table?.querySelector('tbody');
    const bodyRows = tbody ? Array.from(tbody.querySelectorAll('tr')) : [];

    // Auto-adjust text size & cell padding for longer tables so fewer pages are used
    if (table && bodyRows.length > 25 && target.scrollHeight > maxPageDomHeight) {
      table.style.fontSize = '13.5px';
      table.querySelectorAll<HTMLElement>('th, td').forEach((cell) => {
        cell.style.padding = '4px 8px 13px 8px';
        cell.style.fontSize = '13.5px';
        cell.style.lineHeight = '1.3';
      });
    }

    // If everything fits on a single page or there's no multi-row table, render as a single page
    if (target.scrollHeight <= maxPageDomHeight || !table || !tbody || bodyRows.length === 0) {
      const canvas = await html2canvas(target, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        width: pageWidthPx,
        windowWidth: pageWidthPx,
      });

      const imgData = canvasToCompactGrayscaleJpeg(canvas, 0.55);
      const imgHeight = (canvas.height * contentWidth) / canvas.width;

      let heightLeft = imgHeight;
      let positionY = marginY;

      pdf.addImage(imgData, 'JPEG', marginX, positionY, contentWidth, imgHeight, undefined, 'SLOW');
      heightLeft -= usableHeight;

      while (heightLeft > 0) {
        positionY -= usableHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', marginX, positionY, contentWidth, imgHeight, undefined, 'SLOW');
        heightLeft -= usableHeight;
      }
    } else {
      // Paginate row-by-row so every page repeats the document heading, meta bar, and table header
      const docHeader = target.querySelector('.doc-header');
      const metaBar = target.querySelector('.meta-bar');
      const thead = table.querySelector('thead');
      const tfoot = table.querySelector('tfoot');
      const signFooter = target.querySelector('.sign-footer');

      const headerHeight =
        (docHeader ? docHeader.getBoundingClientRect().height + 8 : 0) +
        (metaBar ? metaBar.getBoundingClientRect().height + 8 : 0) +
        (thead ? thead.getBoundingClientRect().height : 0) +
        10; // page-wrap vertical padding & safety buffer

      const tfootHeight = tfoot ? tfoot.getBoundingClientRect().height : 0;
      const signFooterHeight = signFooter ? signFooter.getBoundingClientRect().height + 22 : 0;
      const rowHeights = bodyRows.map((tr) => tr.getBoundingClientRect().height);

      const pageRowGroups: HTMLTableRowElement[][] = [];
      let currentGroup: HTMLTableRowElement[] = [];
      let currentHeight = headerHeight;

      for (let i = 0; i < bodyRows.length; i++) {
        const rh = rowHeights[i];
        if (currentGroup.length > 0 && currentHeight + rh > maxPageDomHeight) {
          pageRowGroups.push(currentGroup);
          currentGroup = [bodyRows[i]];
          currentHeight = headerHeight + rh;
        } else {
          currentGroup.push(bodyRows[i]);
          currentHeight += rh;
        }
      }
      if (currentGroup.length > 0) {
        pageRowGroups.push(currentGroup);
      }

      // Check if tfoot + signFooter fit on the last page; if not, move last row or add a trailing page
      const lastGroupHeight =
        headerHeight +
        pageRowGroups[pageRowGroups.length - 1].reduce(
          (sum, tr) => sum + tr.getBoundingClientRect().height,
          0
        );
      let footerOnSeparatePage = false;
      if (lastGroupHeight + tfootHeight + signFooterHeight > maxPageDomHeight) {
        const lastGroup = pageRowGroups[pageRowGroups.length - 1];
        if (lastGroup.length > 1) {
          const movedRow = lastGroup.pop()!;
          pageRowGroups.push([movedRow]);
        } else {
          footerOnSeparatePage = true;
        }
      }

      const totalPages = pageRowGroups.length + (footerOnSeparatePage ? 1 : 0);

      for (let p = 0; p < totalPages; p++) {
        const isLastPage = p === totalPages - 1;
        const pageContainer = doc.createElement('div');
        pageContainer.className = 'page-wrap';

        if (docHeader) pageContainer.appendChild(docHeader.cloneNode(true));
        if (metaBar) pageContainer.appendChild(metaBar.cloneNode(true));

        const isFooterOnlyPage = footerOnSeparatePage && isLastPage;
        const pageTable = doc.createElement('table');
        if (thead) pageTable.appendChild(thead.cloneNode(true));

        if (!isFooterOnlyPage) {
          const pageTbody = doc.createElement('tbody');
          for (const tr of pageRowGroups[p]) {
            pageTbody.appendChild(tr.cloneNode(true));
          }
          pageTable.appendChild(pageTbody);
        }

        if (isLastPage && tfoot) {
          pageTable.appendChild(tfoot.cloneNode(true));
        }

        if (!isFooterOnlyPage || tfoot) {
          pageContainer.appendChild(pageTable);
        }

        if (isLastPage && signFooter) {
          pageContainer.appendChild(signFooter.cloneNode(true));
        }

        doc.body.innerHTML = '';
        doc.body.appendChild(pageContainer);

        const canvas = await html2canvas(pageContainer, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          width: pageWidthPx,
          windowWidth: pageWidthPx,
        });

        const imgData = canvasToCompactGrayscaleJpeg(canvas, 0.55);
        const imgHeight = Math.min(usableHeight, (canvas.height * contentWidth) / canvas.width);

        if (p > 0) {
          pdf.addPage();
        }
        pdf.addImage(imgData, 'JPEG', marginX, marginY, contentWidth, imgHeight, undefined, 'SLOW');
      }
    }

    const pdfBlob = pdf.output('blob');
    showPdfPreviewModal(safeName, pdfBlob);
  } finally {
    cleanup();
  }
}

/**
 * Generates and directly downloads a neat, black-and-white PDF containing
 * the total amount for all 9 societies.
 */
export function exportAllSocietiesTotalsPdf(
  rows: PatsansthaRow[],
  _sheetTitle = 'शाहूवाडी पतसंस्था कपात',
  monthYearLabel = 'जून २०२५',
  societyNames?: string[],
  extraSocieties: SocietyDef[] = [],
  hiddenSocieties?: boolean[]
) {
  const mainTitle = 'शाहूवाडी पतसंस्था कपात';
  const teacherRows = rows.filter((r) => r.kind === 'teacher');
  const allSocieties = [
    ...SOCIETIES.map((soc, idx) => ({
      ...soc,
      name: societyNames?.[idx]?.trim() || soc.name,
    })),
    ...extraSocieties,
  ].filter((soc) => !hiddenSocieties?.[soc.index]);

  const societyTotals = allSocieties
    .map((soc) => {
      const members = teacherRows.filter((r) => (Number(r.deductions[soc.index]) || 0) > 0);
      const total = members.reduce(
        (acc, r) => acc + (Number(r.deductions[soc.index]) || 0),
        0
      );
      return {
        name: soc.name,
        memberCount: members.length,
        total,
      };
    })
    .filter((s) => s.total > 0)
    .map((s, idx) => ({
      serial: idx + 1,
      ...s,
    }));

  const societyCountMr = toMarathiDigits(societyTotals.length);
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
      <p class="subtitle">सर्व ${escapeHtml(societyCountMr)} पतसंस्था — एकूण रक्कम अहवाल</p>
    </div>
    <div class="meta-bar">
      <span>अहवाल प्रकार: एकत्रित सारांश</span>
      <span>महिना व वर्ष: <strong>${escapeHtml(monthYearLabel)}</strong></span>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width: 48px;">अ नं</th>
          <th>पतसंस्थेचे नाव</th>
          <th class="center" style="width: 95px;">सभासद संख्या</th>
          <th class="right" style="width: 140px;">एकूण रक्कम (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3" class="center">एकूण रक्कम (${escapeHtml(formatMarathiAmountInWords(grandTotal))})</td>
          <td class="right amount">${escapeHtml(formatINR(grandTotal))}</td>
        </tr>
      </tfoot>
    </table>
  `;

  void downloadHtmlAsPdf(`${mainTitle} - सर्व ${societyCountMr} पतसंस्था (${monthYearLabel})`, bodyHtml);
}

/**
 * Generates and directly downloads a neat, black-and-white PDF for a single
 * credit society with the exact society name as the downloaded PDF file name.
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
          <td colspan="4" class="center" style="padding: 20px; color: #555555;">
            या पतसंस्थेसाठी अद्याप कोणत्याही शिक्षकाची कपात रक्कम नोंदवलेली नाही.
          </td>
        </tr>`
      : teacherRows
        .map(
          (r, idx) => `
        <tr>
          <td class="center">${idx + 1}</td>
          <td>${escapeHtml(r.schoolOrKendra || '—')}</td>
          <td>${escapeHtml(r.teacherName || '—')}</td>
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
          <th class="center" style="width: 1%; white-space: nowrap;">अ नं</th>
          <th class="center">शाळेचे नाव</th>
          <th class="center">शिक्षकाचे नाव</th>
          <th class="right" style="width: 1%; white-space: nowrap;">कपात रक्कम (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3" class="center">एकूण कपात रक्कम (${escapeHtml(formatMarathiAmountInWords(totalAmount))})</td>
          <td class="right amount">${escapeHtml(formatINR(totalAmount))}</td>
        </tr>
      </tfoot>
    </table>
  `;

  void downloadHtmlAsPdf(society.name, bodyHtml);
}

export interface KendraMatrixPdfRow {
  kendra: string;
  teacherCount: number;
  expectedTotal: number;
  enteredTotal: number;
  societyTotals: number[];
}

/**
 * Generates and previews/downloads a neat landscape black-and-white PDF
 * for the Kendra-wise & Society-wise Matrix.
 */
export function exportKendraMatrixPdf(
  kendraStats: KendraMatrixPdfRow[],
  visibleSocieties: SocietyDef[],
  monthYearLabel = 'जून २०२५'
) {
  const mainTitle = 'शाहूवाडी पतसंस्था कपात';
  const dedupedMap = new Map<string, KendraMatrixPdfRow>();
  for (const row of kendraStats) {
    const key = normalizeKendraKey(row.kendra);
    if (!key) continue;
    const existing = dedupedMap.get(key);
    if (!existing) {
      dedupedMap.set(key, {
        ...row,
        kendra: cleanKendraName(row.kendra),
        societyTotals: [...row.societyTotals],
      });
    } else {
      existing.teacherCount += row.teacherCount;
      existing.expectedTotal += row.expectedTotal;
      existing.enteredTotal += row.enteredTotal;
      const maxLen = Math.max(existing.societyTotals.length, row.societyTotals.length);
      for (let i = 0; i < maxLen; i++) {
        existing.societyTotals[i] = (existing.societyTotals[i] ?? 0) + (row.societyTotals[i] ?? 0);
      }
    }
  }
  const uniqueKendraStats = Array.from(dedupedMap.values());

  const totalTeachers = uniqueKendraStats.reduce((acc, k) => acc + k.teacherCount, 0);
  const totalEntered = uniqueKendraStats.reduce((acc, k) => acc + k.enteredTotal, 0);
  const totalExpected = uniqueKendraStats.reduce((acc, k) => acc + k.expectedTotal, 0);
  const societyGrand = visibleSocieties.map((s) =>
    uniqueKendraStats.reduce((acc, k) => acc + (k.societyTotals[s.index] ?? 0), 0)
  );

  const societyHeaders = visibleSocieties
    .map(
      (s) =>
        `<th class="right" style="font-size: 12.5px; line-height: 1.38; padding: 6px 5px 8px 5px;">${escapeHtml(s.shortName)}</th>`
    )
    .join('');

  const rowsHtml = uniqueKendraStats
    .map(
      (k, idx) => `
      <tr>
        <td class="center" style="font-size: 12.5px; line-height: 1.35; padding: 5px 4px 11px 4px;">${idx + 1}</td>
        <td class="center" style="font-size: 12.5px; line-height: 1.35; font-weight: 700; padding: 5px 5px 11px 5px; white-space: nowrap;">${escapeHtml(k.kendra)}</td>
        <td class="center amount" style="font-size: 12.5px; line-height: 1.35; padding: 5px 4px 11px 4px;">${k.teacherCount}</td>
        ${visibleSocieties
          .map(
            (s) =>
              `<td class="right amount" style="font-size: 12.5px; line-height: 1.35; padding: 5px 4px 11px 4px;">${escapeHtml(
                formatNumberIN(k.societyTotals[s.index] ?? 0)
              )}</td>`
          )
          .join('')}
        <td class="right amount" style="font-size: 11.5px; font-weight: 700; padding: 7px 6px;">${escapeHtml(
            formatNumberIN(k.enteredTotal)
          )}</td>
        <td class="right amount" style="font-size: 11.5px; font-weight: 700; padding: 7px 6px;">${escapeHtml(
            formatNumberIN(k.expectedTotal)
          )}</td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="doc-header">
      <h1>${escapeHtml(mainTitle)}</h1>
      <p class="subtitle">केंद्रनिहाय व पतसंस्थानिहाय एकत्रित तक्ता (Kendra-wise Matrix)</p>
    </div>
    <div class="meta-bar" style="font-size: 14px;">
      <span>एकूण केंद्रे: <strong>${uniqueKendraStats.length}</strong> • एकूण शिक्षक: <strong>${totalTeachers}</strong></span>
      <span>महिना व वर्ष: <strong>${escapeHtml(monthYearLabel)}</strong></span>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width: 34px; font-size: 12.5px; line-height: 1.35; padding: 5px 4px 10px 4px;">अ नं</th>
          <th class="center" style="font-size: 12.5px; line-height: 1.35; padding: 5px 5px 10px 5px;">केंद्र</th>
          <th class="center" style="width: 46px; font-size: 12.5px; line-height: 1.35; padding: 5px 4px 10px 4px;">शिक्षक</th>
          ${societyHeaders}
          <th class="right" style="font-size: 13px; line-height: 1.35; padding: 5px 4px 10px 4px;">एकूण</th>
          <th class="right" style="font-size: 13px; line-height: 1.35; padding: 5px 4px 10px 4px;">अपेक्षित कपात</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="2" class="center" style="font-size: 12px; padding: 8px 6px;">एकूण बेरीज</td>
          <td class="center amount" style="font-size: 11.5px; padding: 8px 5px;">${totalTeachers}</td>
          ${societyGrand
      .map(
        (val) =>
          `<td class="right amount" style="font-size: 11.5px; padding: 8px 6px;">${escapeHtml(
            formatNumberIN(val)
          )}</td>`
      )
      .join('')}
          <td class="right amount" style="font-size: 12px; padding: 8px 6px;">${escapeHtml(
        formatNumberIN(totalEntered)
      )}</td>
          <td class="right amount" style="font-size: 12px; padding: 8px 6px;">${escapeHtml(
        formatNumberIN(totalExpected)
      )}</td>
        </tr>
      </tfoot>
    </table>
  `;

  void downloadHtmlAsPdf(
    `केंद्रनिहाय_पतसंस्था_तक्ता_${monthYearLabel}`,
    bodyHtml,
    'landscape'
  );
}

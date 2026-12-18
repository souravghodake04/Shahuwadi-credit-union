import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import * as XLSX from 'xlsx';
import type { PatsansthaRow, SheetMetadata, SocietyDef } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';
import { parseRowsFromMatrix, sumDeductions } from './csvParser';
import { toMarathiDigits } from './formatters';

export async function importSpreadsheetFile(file: File): Promise<{
  metadata: SheetMetadata;
  rows: PatsansthaRow[];
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(worksheet, {
    header: 1,
    defval: '',
    raw: true,
  });
  return parseRowsFromMatrix(matrix, file.name);
}

/**
 * Compute live subtotals for each section & grand total so exported Excel matches the live app state.
 */
export function buildExportMatrix(
  rows: PatsansthaRow[],
  metadata: SheetMetadata,
  monthNameMr = 'जून',
  societyNames?: string[],
  year = 2025,
  extraSocieties: SocietyDef[] = [],
  hiddenSocieties?: boolean[]
): (string | number)[][] {
  const allSocieties = [
    ...SOCIETIES.map((s, idx) => ({
      ...s,
      name: societyNames?.[idx]?.trim() || s.name,
    })),
    ...extraSocieties,
  ];
  const visibleSocieties = allSocieties.filter((s) => !hiddenSocieties?.[s.index]);
  const totalSocCount = allSocieties.length;
  const totalCols = 6 + visibleSocieties.length;

  const headers = [
    'अ नं',
    'शाळेचे नाव',
    'शिक्षकाचे नाव',
    ...visibleSocieties.map((s) => s.name),
    'एकूण',
    'Tally Match',
    metadata.expectedColumnTitle || `संस्था कपात ${monthNameMr} ${year} खालील प्रमाणे आहे`,
  ];

  const sheetData: (string | number)[][] = [
    ['', `शाहूवाडी पतसंस्था कपात - ${monthNameMr} ${toMarathiDigits(year)} (${year})`, ...new Array(Math.max(0, totalCols - 2)).fill('')],
    headers,
    new Array(totalCols).fill(''),
  ];

  // Track running block totals for kendra_break and total rows
  let blockSocietyTotals = new Array(totalSocCount).fill(0);
  let blockCustom = 0;
  let blockExpected = 0;

  const grandSocietyTotals = new Array(totalSocCount).fill(0);
  let grandCustom = 0;
  let grandExpected = 0;

  for (const row of rows) {
    if (row.kind === 'kendra_header') {
      sheetData.push([row.serialNo, row.schoolOrKendra, '', ...new Array(Math.max(0, totalCols - 3)).fill('')]);
      blockSocietyTotals = new Array(totalSocCount).fill(0);
      blockCustom = 0;
      blockExpected = 0;
    } else if (row.kind === 'teacher') {
      const rowSum = sumDeductions(row.deductions, row.customDeductions, hiddenSocieties);
      const isMatch = rowSum === row.expectedTotal ? 'True' : 'False';
      row.deductions.forEach((val, idx) => {
        if (idx < totalSocCount) {
          blockSocietyTotals[idx] += val;
          grandSocietyTotals[idx] += val;
        }
      });
      const customSum = (row.customDeductions ?? []).reduce(
        (acc, c) => acc + (Number(c.amount) || 0),
        0
      );
      blockCustom += customSum;
      grandCustom += customSum;
      blockExpected += row.expectedTotal;
      grandExpected += row.expectedTotal;

      sheetData.push([
        row.serialNo,
        row.schoolOrKendra,
        row.teacherName,
        ...visibleSocieties.map((s) => row.deductions[s.index] ?? 0),
        rowSum,
        isMatch,
        row.expectedTotal,
      ]);
    } else if (row.kind === 'kendra_break') {
      const blockSum = sumDeductions(blockSocietyTotals, undefined, hiddenSocieties) + blockCustom;
      const isMatch = blockSum === blockExpected ? 'True' : 'False';
      sheetData.push([
        row.serialNo,
        row.schoolOrKendra,
        '',
        ...visibleSocieties.map((s) => blockSocietyTotals[s.index] ?? 0),
        blockSum,
        isMatch,
        blockExpected,
      ]);
      blockSocietyTotals = new Array(totalSocCount).fill(0);
      blockCustom = 0;
      blockExpected = 0;
    } else if (row.kind === 'total') {
      const blockSum = sumDeductions(blockSocietyTotals, undefined, hiddenSocieties) + blockCustom;
      const isMatch = blockSum === blockExpected ? 'True' : 'False';
      sheetData.push([
        row.serialNo,
        '',
        'TOTAL',
        ...visibleSocieties.map((s) => blockSocietyTotals[s.index] ?? 0),
        blockSum,
        isMatch,
        blockExpected,
      ]);
      blockSocietyTotals = new Array(totalSocCount).fill(0);
      blockCustom = 0;
      blockExpected = 0;
    } else if (row.kind === 'subtotal') {
      const grandSum = sumDeductions(grandSocietyTotals, undefined, hiddenSocieties) + grandCustom;
      const isMatch = grandSum === grandExpected ? 'True' : 'False';
      sheetData.push([
        '',
        '',
        'SUB TOTAL',
        ...visibleSocieties.map((s) => grandSocietyTotals[s.index] ?? 0),
        grandSum,
        isMatch,
        grandExpected,
      ]);
    }
  }

  return sheetData;
}

export function exportToXlsx(
  rows: PatsansthaRow[],
  metadata: SheetMetadata,
  monthNameMr = 'जून',
  societyNames?: string[],
  year = 2025,
  extraSocieties: SocietyDef[] = [],
  hiddenSocieties?: boolean[]
) {
  const matrix = buildExportMatrix(
    rows,
    metadata,
    monthNameMr,
    societyNames,
    year,
    extraSocieties,
    hiddenSocieties
  );
  const worksheet = XLSX.utils.aoa_to_sheet(matrix);
  const visibleSocCount = [...SOCIETIES, ...extraSocieties].filter(
    (s) => !hiddenSocieties?.[s.index]
  ).length;

  // Set readable column widths
  worksheet['!cols'] = [
    { wch: 7 },
    { wch: 42 },
    { wch: 30 },
    ...new Array(visibleSocCount).fill(null).map(() => ({ wch: 15 })),
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  const sheetTabName = `पतसंस्था ${monthNameMr} ${year}`.slice(0, 31);
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetTabName);
  downloadCenteredXlsx(workbook, `शाहूवाडी_पतसंस्था_कपात_${monthNameMr}_${year}.xlsx`);
}

/**
 * Writes an XLSX workbook and injects horizontal+vertical center alignment
 * into xl/styles.xml so all cells open centered in Excel / LibreOffice / Sheets.
 */
function downloadCenteredXlsx(workbook: XLSX.WorkBook, filename: string) {
  const raw = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const files = unzipSync(new Uint8Array(raw));
  const stylesBytes = files['xl/styles.xml'];
  if (stylesBytes) {
    const xml = strFromU8(stylesBytes);
    const updatedXml = xml.replace(
      /(<cellXfs\b[^>]*>)([\s\S]*?)(<\/cellXfs>)/,
      (_full, openTag: string, inner: string, closeTag: string) => {
        const centeredInner = inner
          .replace(/<xf\b([^>]*?)\/>/g, (_m, attrs: string) => {
            const withApply = /\bapplyAlignment=/.test(attrs)
              ? attrs
              : `${attrs} applyAlignment="1"`;
            return `<xf${withApply}><alignment horizontal="center" vertical="center"/></xf>`;
          })
          .replace(/<xf\b([^>]*?)>([\s\S]*?)<\/xf>/g, (_m, attrs: string, body: string) => {
            if (/<alignment\b/.test(body)) return _m;
            const withApply = /\bapplyAlignment=/.test(attrs)
              ? attrs
              : `${attrs} applyAlignment="1"`;
            return `<xf${withApply}>${body}<alignment horizontal="center" vertical="center"/></xf>`;
          });
        return `${openTag}${centeredInner}${closeTag}`;
      }
    );
    files['xl/styles.xml'] = strToU8(updatedXml);
  }

  const outBytes = zipSync(files);
  const blob = new Blob([new Uint8Array(outBytes)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadMatrixAsCsv(matrix: (string | number)[][], filename: string) {
  const worksheet = XLSX.utils.aoa_to_sheet(matrix);
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToCsv(
  rows: PatsansthaRow[],
  metadata: SheetMetadata,
  monthNameMr = 'जून',
  societyNames?: string[],
  year = 2025,
  extraSocieties: SocietyDef[] = [],
  hiddenSocieties?: boolean[]
) {
  const matrix = buildExportMatrix(
    rows,
    metadata,
    monthNameMr,
    societyNames,
    year,
    extraSocieties,
    hiddenSocieties
  );
  downloadMatrixAsCsv(matrix, `शाहूवाडी_पतसंस्था_कपात_${monthNameMr}_${year}.csv`);
}

/**
 * Export entered deduction rows (> 0) for a single credit society as CSV.
 */
export function exportSocietyCsv(
  society: SocietyDef,
  rows: PatsansthaRow[],
  sheetTitle = 'माहे-जून2025 पतसंस्था कपात'
) {
  const teacherRows = rows.filter(
    (r) => r.kind === 'teacher' && (r.deductions[society.index] ?? 0) > 0
  );

  const totalAmount = teacherRows.reduce(
    (acc, r) => acc + (r.deductions[society.index] ?? 0),
    0
  );
  const totalExpected = teacherRows.reduce((acc, r) => acc + r.expectedTotal, 0);

  const matrix: (string | number)[][] = [
    ['', sheetTitle, society.name, '', '', ''],
    ['अ नं', 'केंद्र', 'शाळेचे नाव', 'शिक्षकाचे नाव', `${society.name} (कपात रक्कम)`, 'एकूण अपेक्षित कपात'],
    ...teacherRows.map((r) => [
      r.serialNo,
      r.kendra,
      r.schoolOrKendra,
      r.teacherName,
      r.deductions[society.index],
      r.expectedTotal,
    ]),
    ['', '', '', 'एकूण (TOTAL)', totalAmount, totalExpected],
  ];

  downloadMatrixAsCsv(matrix, `${society.id}_June_2025.csv`);
}

/**
 * Export summary of all 9 credit societies as CSV.
 */
export function exportAllSocietiesSummaryCsv(
  rows: PatsansthaRow[],
  sheetTitle = 'माहे-जून2025 पतसंस्था कपात'
) {
  const teacherRows = rows.filter((r) => r.kind === 'teacher');
  const societyStats = SOCIETIES.map((soc) => {
    const members = teacherRows.filter((r) => (r.deductions[soc.index] ?? 0) > 0);
    const total = members.reduce((acc, r) => acc + (r.deductions[soc.index] ?? 0), 0);
    return { soc, memberCount: members.length, total };
  });

  const grandTotal = societyStats.reduce((acc, s) => acc + s.total, 0);

  const matrix: (string | number)[][] = [
    ['', sheetTitle, 'सर्व ९ पतसंस्थांचा एकत्रित सारांश', '', ''],
    ['अ नं', 'पतसंस्थेचे नाव', 'सभासद शिक्षक संख्या', 'नोंदवलेली एकूण रक्कम', 'टक्केवारी (%)'],
    ...societyStats.map((s, idx) => [
      idx + 1,
      s.soc.name,
      s.memberCount,
      s.total,
      grandTotal > 0 ? `${((s.total / grandTotal) * 100).toFixed(2)}%` : '0.00%',
    ]),
    ['', 'एकूण (GRAND TOTAL)', '', grandTotal, grandTotal > 0 ? '100.00%' : '0.00%'],
  ];

  downloadMatrixAsCsv(matrix, 'All_9_Patsanstha_Summary_June_2025.csv');
}

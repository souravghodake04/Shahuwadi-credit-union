import type { CustomDeductionItem, PatsansthaRow, SheetMetadata } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';

/** Parse a single CSV line respecting double-quoted fields */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function toNumber(val: string | number | undefined | null): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseRowsFromMatrix(matrix: (string | number | boolean | null | undefined)[][], sourceName = 'माहे-जून2025 पतसंस्था कपात.xlsx'): {
  metadata: SheetMetadata;
  rows: PatsansthaRow[];
} {
  let title = 'माहे-जून2025 पतसंस्था कपात';
  let expectedColumnTitle = 'संस्था कपात जून 2025 खालील प्रमाणे आहे';
  let headerRowIndex = -1;
  let headerCells: string[] = [];

  for (let i = 0; i < Math.min(10, matrix.length); i++) {
    const row = matrix[i].map((c) => (c == null ? '' : String(c).trim()));
    const joined = row.join(' ');
    if (joined.includes('माहे-') || joined.includes('पतसंस्था कपात')) {
      const nonEmpty = row.find((c) => c.length > 0);
      if (nonEmpty) title = nonEmpty;
    }
    if (row.some((c) => c.includes('शाळेचे नाव')) || row.some((c) => c.includes('शिक्षकाचे नाव'))) {
      headerRowIndex = i;
      headerCells = row;
      break;
    }
  }

  const findHeaderIndex = (patterns: string[], fallback: number): number => {
    const idx = headerCells.findIndex((c) => {
      const norm = c.toLowerCase().replace(/\s+/g, ' ').trim();
      return patterns.some((p) => norm.includes(p));
    });
    return idx >= 0 ? idx : fallback;
  };

  const kendraCol = headerCells.findIndex((c) => c.includes('केंद्र'));
  const hasSeparateKendraCol = kendraCol >= 0;

  const serialCol = findHeaderIndex(['अ नं', 'अ.नं', 'sr', 'serial'], 0);
  const schoolCol = findHeaderIndex(
    ['शाळेचे नाव', 'शाळा'],
    hasSeparateKendraCol ? 2 : 1
  );
  const teacherCol = findHeaderIndex(
    ['शिक्षकाचे नाव', 'शिक्षक'],
    hasSeparateKendraCol ? 3 : 2
  );
  const societyCols = SOCIETIES.map((soc, idx) => {
    const normName = soc.name.toLowerCase().replace(/\s+/g, ' ').trim();
    const shortKey = soc.shortName.toLowerCase().split(' ')[0];
    const found = headerCells.findIndex((c) => {
      const norm = c.toLowerCase().replace(/\s+/g, ' ').trim();
      return (
        norm.includes(normName) ||
        norm.includes(soc.shortName.toLowerCase()) ||
        (shortKey.length >= 3 && norm.includes(shortKey))
      );
    });
    return found >= 0 ? found : teacherCol + 1 + idx;
  });
  const matchCol = findHeaderIndex(
    ['tally match', 'match'],
    teacherCol + 11
  );
  const expectedCol = findHeaderIndex(
    ['संस्था कपात', 'अपेक्षित', 'खालील प्रमाणे'],
    teacherCol + 12
  );

  if (headerCells[expectedCol]) {
    expectedColumnTitle = headerCells[expectedCol];
  }

  const startIndex = headerRowIndex >= 0 ? headerRowIndex + 1 : 2;
  const parsedRows: PatsansthaRow[] = [];
  let currentKendra = 'SHIVARE MANGAON';
  let hasActiveKendraBlock = false;

  for (let i = startIndex; i < matrix.length; i++) {
    const raw = matrix[i];
    if (!raw) continue;
    const cols = raw.map((c) => (c == null ? '' : String(c).trim()));

    // Skip completely empty rows
    if (cols.every((c) => c === '')) continue;

    const serialNo = cols[serialCol] ?? '';
    const kendraCell = hasSeparateKendraCol ? (cols[kendraCol] ?? '') : '';
    const col1 = cols[schoolCol] ?? '';
    const teacherName = cols[teacherCol] ?? '';
    const deductions = societyCols.map((cIdx) => toNumber(cols[cIdx]));
    const rawFlag = cols[matchCol] ?? '';
    const expectedTotal = toNumber(cols[expectedCol]);

    // Check TOTAL / SUB TOTAL rows
    if (teacherName.toUpperCase() === 'TOTAL') {
      parsedRows.push({
        id: `row-${i}-total`,
        rowNumber: i + 1,
        kind: 'total',
        serialNo,
        schoolOrKendra: col1 || currentKendra,
        teacherName: 'TOTAL',
        kendra: currentKendra,
        deductions,
        expectedTotal,
        rawMatchFlag: rawFlag,
      });
      hasActiveKendraBlock = false;
      continue;
    }

    if (teacherName.toUpperCase() === 'SUB TOTAL') {
      parsedRows.push({
        id: `row-${i}-subtotal`,
        rowNumber: i + 1,
        kind: 'subtotal',
        serialNo,
        schoolOrKendra: col1,
        teacherName: 'SUB TOTAL',
        kendra: 'ALL',
        deductions,
        expectedTotal,
        rawMatchFlag: rawFlag,
      });
      hasActiveKendraBlock = false;
      continue;
    }

    // Separate Kendra column format (16 columns: Col B = केंद्रनिहाय सारांश)
    if (hasSeparateKendraCol && !teacherName && kendraCell) {
      if (hasActiveKendraBlock) {
        parsedRows.push({
          id: `row-${i}-kendra-brk`,
          rowNumber: i + 1,
          kind: 'kendra_break',
          serialNo: '',
          schoolOrKendra: `${currentKendra} एकूण`,
          teacherName: '',
          kendra: currentKendra,
          deductions: new Array(SOCIETIES.length).fill(0),
          expectedTotal: 0,
        });
      }
      currentKendra = kendraCell;
      hasActiveKendraBlock = true;
      parsedRows.push({
        id: `row-${i}-kendra-hdr`,
        rowNumber: i + 1,
        kind: 'kendra_header',
        serialNo,
        schoolOrKendra: kendraCell,
        teacherName: '',
        kendra: kendraCell,
        deductions: new Array(SOCIETIES.length).fill(0),
        expectedTotal: 0,
      });
      continue;
    }

    // Legacy 15-column Kendra header or Kendra break/subtotal row (teacherName is empty, col1 has Kendra name)
    if (!hasSeparateKendraCol && !teacherName && col1) {
      const hasAnyNumbers = deductions.some((n) => n !== 0) || expectedTotal !== 0 || rawFlag !== '';
      if (!hasAnyNumbers) {
        currentKendra = col1;
        parsedRows.push({
          id: `row-${i}-kendra-hdr`,
          rowNumber: i + 1,
          kind: 'kendra_header',
          serialNo,
          schoolOrKendra: col1,
          teacherName: '',
          kendra: col1,
          deductions: new Array(SOCIETIES.length).fill(0),
          expectedTotal: 0,
        });
      } else {
        const prevKendra = currentKendra;
        currentKendra = col1;
        parsedRows.push({
          id: `row-${i}-kendra-brk`,
          rowNumber: i + 1,
          kind: 'kendra_break',
          serialNo,
          schoolOrKendra: col1,
          teacherName: '',
          kendra: prevKendra,
          deductions,
          expectedTotal,
          rawMatchFlag: rawFlag,
        });
      }
      continue;
    }

    // Teacher row
    if (teacherName) {
      if (hasSeparateKendraCol && kendraCell) {
        currentKendra = kendraCell;
      }
      hasActiveKendraBlock = true;
      parsedRows.push({
        id: `row-${i}-teacher`,
        rowNumber: i + 1,
        kind: 'teacher',
        serialNo,
        schoolOrKendra: col1,
        teacherName,
        kendra: currentKendra,
        deductions,
        expectedTotal,
        rawMatchFlag: rawFlag,
      });
    }
  }

  // Close the final Kendra block cleanly if separate Kendra column was used and no trailing subtotal exists
  if (
    hasSeparateKendraCol &&
    hasActiveKendraBlock &&
    parsedRows.length > 0 &&
    parsedRows[parsedRows.length - 1].kind === 'teacher'
  ) {
    parsedRows.push({
      id: `row-end-kendra-brk`,
      rowNumber: parsedRows.length + 1,
      kind: 'kendra_break',
      serialNo: '',
      schoolOrKendra: `${currentKendra} एकूण`,
      teacherName: '',
      kendra: currentKendra,
      deductions: new Array(SOCIETIES.length).fill(0),
      expectedTotal: 0,
    });
    parsedRows.push({
      id: `row-end-subtotal`,
      rowNumber: parsedRows.length + 1,
      kind: 'subtotal',
      serialNo: '',
      schoolOrKendra: 'सर्व केंद्रे एकूण',
      teacherName: 'SUB TOTAL',
      kendra: 'ALL',
      deductions: new Array(SOCIETIES.length).fill(0),
      expectedTotal: 0,
    });
  }

  return {
    metadata: {
      title,
      expectedColumnTitle,
      sourceName,
    },
    rows: parsedRows,
  };
}

export function parseCsvString(csv: string, sourceName?: string) {
  const lines = csv.split(/\r?\n/);
  const matrix = lines.map((line) => parseCsvLine(line));
  return parseRowsFromMatrix(matrix, sourceName);
}

export function sumDeductions(
  deductions: number[],
  customDeductions?: CustomDeductionItem[],
  hiddenSocieties?: boolean[]
): number {
  const base = deductions.reduce((acc, v, idx) => {
    if (hiddenSocieties?.[idx]) return acc;
    return acc + (Number.isFinite(v) ? v : 0);
  }, 0);
  const extra = (customDeductions ?? []).reduce(
    (acc, item) => acc + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  return base + extra;
}

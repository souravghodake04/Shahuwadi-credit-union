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

  for (let i = 0; i < Math.min(10, matrix.length); i++) {
    const row = matrix[i].map((c) => (c == null ? '' : String(c).trim()));
    const joined = row.join(' ');
    if (joined.includes('माहे-') || joined.includes('पतसंस्था कपात')) {
      const nonEmpty = row.find((c) => c.length > 0);
      if (nonEmpty) title = nonEmpty;
    }
    if (row.some((c) => c.includes('शाळेचे नाव')) || row.some((c) => c.includes('शिक्षकाचे नाव'))) {
      headerRowIndex = i;
      if (row[14]) expectedColumnTitle = row[14];
      break;
    }
  }

  const startIndex = headerRowIndex >= 0 ? headerRowIndex + 1 : 2;
  const parsedRows: PatsansthaRow[] = [];
  let currentKendra = 'SHIVARE MANGAON';

  for (let i = startIndex; i < matrix.length; i++) {
    const raw = matrix[i];
    if (!raw) continue;
    const cols = raw.map((c) => (c == null ? '' : String(c).trim()));

    // Skip completely empty rows
    if (cols.every((c) => c === '')) continue;

    const serialNo = cols[0] ?? '';
    const col1 = cols[1] ?? '';
    const teacherName = cols[2] ?? '';
    const deductions = SOCIETIES.map((_, idx) => toNumber(cols[3 + idx]));
    const rawFlag = cols[13] ?? '';
    const expectedTotal = toNumber(cols[14]);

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
      continue;
    }

    // Kendra header or Kendra break/subtotal row (teacherName is empty, col1 has Kendra name)
    if (!teacherName && col1) {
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
        // In this Excel sheet, the row marks the end of the previous block's subtotal
        // AND introduces the next Kendra name!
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
  customDeductions?: CustomDeductionItem[]
): number {
  const base = deductions.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0);
  const extra = (customDeductions ?? []).reduce(
    (acc, item) => acc + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  return base + extra;
}

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  Columns3,
  Layers,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { SOCIETIES, type PatsansthaRow, type SheetMetadata } from '../types/patsanstha';
import { parseRowsFromMatrix, sumDeductions } from '../utils/csvParser';
import { formatINR } from '../utils/formatters';

interface DynamicExcelUploadModalProps {
  file: File;
  workbook: XLSX.WorkBook;
  kendras: string[];
  onClose: () => void;
  onImport: (payload: {
    metadata: SheetMetadata;
    rows: PatsansthaRow[];
    mode: 'replace' | 'append';
  }) => void;
}

interface ColumnMapping {
  serialNo: number;
  kendra: number;
  schoolOrKendra: number;
  teacherName: number;
  expectedTotal: number;
  societies: number[]; // length 9, -1 means unmapped
}

function normalizeHeader(val: string): string {
  return val.toLowerCase().replace(/\s+/g, ' ').trim();
}

function toNum(val: unknown): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function detectHeaderAndMapping(matrix: unknown[][]): {
  headerRowIdx: number;
  headers: string[];
  mapping: ColumnMapping;
  isStandardFormat: boolean;
} {
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(12, matrix.length); i++) {
    const row = (matrix[i] ?? []).map((c) => normalizeHeader(String(c ?? '')));
    if (
      row.some(
        (c) =>
          c.includes('शिक्षकाचे नाव') ||
          c.includes('शाळेचे नाव') ||
          c.includes('teacher') ||
          c.includes('school')
      )
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaderRow = matrix[headerRowIdx] ?? [];
  const maxCols = Math.max(
    rawHeaderRow.length,
    ...matrix.slice(headerRowIdx + 1, headerRowIdx + 10).map((r) => (r ?? []).length)
  );
  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const cell = String(rawHeaderRow[idx] ?? '').trim();
    return cell || `Column ${idx + 1}`;
  });

  const findCol = (patterns: string[]): number =>
    headers.findIndex((h) => {
      const norm = normalizeHeader(h);
      return patterns.some((p) => norm.includes(p));
    });

  const serialNo = findCol(['अ नं', 'अ.नं', 'sr', 'serial', 'no.']);
  const kendra = findCol(['केंद्र', 'kendra', 'center']);
  const schoolOrKendra = findCol(['शाळेचे नाव', 'शाळा', 'school']);
  const teacherName = findCol(['शिक्षकाचे नाव', 'शिक्षक', 'teacher', 'name']);
  const expectedTotal = findCol([
    'संस्था कपात',
    'अपेक्षित',
    'expected',
    'जून 2025',
    'खालील प्रमाणे',
  ]);

  const societies = SOCIETIES.map((soc) => {
    const idx = headers.findIndex((h) => {
      const norm = normalizeHeader(h);
      const shortKey = normalizeHeader(soc.shortName).split(' ')[0];
      return (
        norm.includes(normalizeHeader(soc.name)) ||
        norm.includes(normalizeHeader(soc.shortName)) ||
        (shortKey.length >= 3 && norm.includes(shortKey))
      );
    });
    return idx;
  });

  const isStandardFormat =
    headers.some((h) => normalizeHeader(h).includes('शाळेचे नाव')) &&
    headers.some((h) => normalizeHeader(h).includes('शिक्षकाचे नाव')) &&
    societies.filter((s) => s >= 0).length >= 7;

  return {
    headerRowIdx,
    headers,
    mapping: {
      serialNo,
      kendra,
      schoolOrKendra,
      teacherName,
      expectedTotal,
      societies,
    },
    isStandardFormat,
  };
}

export function DynamicExcelUploadModal({
  file,
  workbook,
  kendras,
  onClose,
  onImport,
}: DynamicExcelUploadModalProps) {
  const sheetNames = workbook.SheetNames;
  const [selectedSheet, setSelectedSheet] = useState(sheetNames[0] ?? '');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [defaultKendra, setDefaultKendra] = useState(
    kendras[0] || 'SHIVARE MANGAON'
  );

  const matrix = useMemo(() => {
    const ws = workbook.Sheets[selectedSheet];
    if (!ws) return [] as unknown[][];
    return XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      raw: true,
    });
  }, [workbook, selectedSheet]);

  const detected = useMemo(() => detectHeaderAndMapping(matrix), [matrix]);
  const [headerRowIdx, setHeaderRowIdx] = useState(detected.headerRowIdx);
  const [mapping, setMapping] = useState<ColumnMapping>(detected.mapping);

  // Sync mapping when sheet changes
  const handleSheetChange = (nextSheet: string) => {
    setSelectedSheet(nextSheet);
    const ws = workbook.Sheets[nextSheet];
    const nextMatrix = ws
      ? XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true })
      : [];
    const nextDetected = detectHeaderAndMapping(nextMatrix);
    setHeaderRowIdx(nextDetected.headerRowIdx);
    setMapping(nextDetected.mapping);
  };

  const headers = useMemo(() => {
    const rawHeaderRow = matrix[headerRowIdx] ?? [];
    const maxCols = Math.max(
      rawHeaderRow.length,
      ...matrix.slice(headerRowIdx + 1, headerRowIdx + 10).map((r) => (r ?? []).length)
    );
    return Array.from({ length: maxCols }, (_, idx) => {
      const cell = String(rawHeaderRow[idx] ?? '').trim();
      return cell || `Column ${idx + 1}`;
    });
  }, [matrix, headerRowIdx]);

  const parsedResult = useMemo(() => {
    if (detected.isStandardFormat && headerRowIdx === detected.headerRowIdx) {
      const std = parseRowsFromMatrix(
        matrix as (string | number | boolean | null | undefined)[][],
        file.name
      );
      const stdTeachers = std.rows.filter((r) => r.kind === 'teacher');
      if (stdTeachers.length > 0) {
        return std;
      }
    }

    const rows: PatsansthaRow[] = [];
    const fallbackKendra = defaultKendra.trim().toUpperCase() || 'SHIVARE MANGAON';
    const kendraBuckets = new Map<string, PatsansthaRow[]>();

    for (let i = headerRowIdx + 1; i < matrix.length; i++) {
      const raw = matrix[i] ?? [];
      if (raw.every((c) => String(c ?? '').trim() === '')) continue;

      const teacherName =
        mapping.teacherName >= 0
          ? String(raw[mapping.teacherName] ?? '').trim()
          : '';
      const schoolOrKendra =
        mapping.schoolOrKendra >= 0
          ? String(raw[mapping.schoolOrKendra] ?? '').trim()
          : '';
      const serialNo =
        mapping.serialNo >= 0 ? String(raw[mapping.serialNo] ?? '').trim() : String(rows.length + 1);
      const kendraVal =
        mapping.kendra >= 0
          ? String(raw[mapping.kendra] ?? '').trim().toUpperCase() || fallbackKendra
          : fallbackKendra;

      const upperTeacher = teacherName.toUpperCase();
      if (
        !teacherName ||
        upperTeacher === 'TOTAL' ||
        upperTeacher === 'SUB TOTAL' ||
        upperTeacher.includes('एकूण')
      ) {
        continue;
      }

      const deductions = mapping.societies.map((colIdx) =>
        colIdx >= 0 ? Math.max(0, toNum(raw[colIdx])) : 0
      );
      const expectedTotal =
        mapping.expectedTotal >= 0
          ? Math.max(0, toNum(raw[mapping.expectedTotal]))
          : sumDeductions(deductions);

      const teacherRow: PatsansthaRow = {
        id: `dyn-${i}-${Date.now()}`,
        rowNumber: i + 1,
        kind: 'teacher',
        serialNo,
        schoolOrKendra: schoolOrKendra || kendraVal,
        teacherName,
        kendra: kendraVal,
        deductions,
        expectedTotal,
      };

      const bucket = kendraBuckets.get(kendraVal) ?? [];
      bucket.push(teacherRow);
      kendraBuckets.set(kendraVal, bucket);
    }

    for (const [kendraName, teachers] of kendraBuckets.entries()) {
      rows.push({
        id: `kendra-header-${kendraName}-${Date.now()}`,
        rowNumber: rows.length + 1,
        kind: 'kendra_header',
        serialNo: '',
        schoolOrKendra: kendraName,
        teacherName: '',
        kendra: kendraName,
        deductions: new Array(9).fill(0),
        expectedTotal: 0,
      });
      rows.push(...teachers);
      rows.push({
        id: `kendra-break-${kendraName}-${Date.now()}`,
        rowNumber: rows.length + 1,
        kind: 'kendra_break',
        serialNo: '',
        schoolOrKendra: `${kendraName} एकूण`,
        teacherName: '',
        kendra: kendraName,
        deductions: new Array(9).fill(0),
        expectedTotal: 0,
      });
    }

    if (rows.length > 0) {
      rows.push({
        id: `subtotal-${Date.now()}`,
        rowNumber: rows.length + 1,
        kind: 'subtotal',
        serialNo: '',
        schoolOrKendra: 'सर्व केंद्रे एकूण',
        teacherName: 'SUB TOTAL',
        kendra: 'ALL',
        deductions: new Array(9).fill(0),
        expectedTotal: 0,
      });
    }

    return {
      metadata: {
        title: 'शाहूवाडी पतसंस्था कपात',
        expectedColumnTitle: 'संस्था कपात जून 2025 खालील प्रमाणे आहे',
        sourceName: file.name,
      },
      rows,
    };
  }, [
    detected,
    headerRowIdx,
    matrix,
    file.name,
    mapping,
    defaultKendra,
  ]);

  const previewTeachers = useMemo(
    () => parsedResult.rows.filter((r) => r.kind === 'teacher'),
    [parsedResult.rows]
  );

  const previewTotalAmount = useMemo(
    () =>
      previewTeachers.reduce(
        (acc, r) => acc + sumDeductions(r.deductions, r.customDeductions),
        0
      ),
    [previewTeachers]
  );

  const renderColSelect = (
    label: string,
    value: number,
    onChange: (colIdx: number) => void
  ) => (
    <div>
      <label className="block text-[11px] font-bold text-slate-600 mb-1 truncate" title={label}>
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full px-2.5 py-1.5 text-xs font-medium bg-[#dde6f2] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
      >
        <option value={-1}>— लागू नाही —</option>
        {headers.map((h, idx) => (
          <option key={idx} value={idx}>
            {idx + 1}. {h}
          </option>
        ))}
      </select>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4">
      <div className="animate-fade-slide-up bg-[#dde6f2] rounded-3xl shadow-2xl ring-1 ring-slate-900/10 border border-slate-200/80 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">
                डायनॅमिक Excel / CSV अपलोड
              </h2>
              <p className="text-xs text-slate-300 truncate max-w-md">
                फाइल: {file.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-[#dde6f2]/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto tally-scroll p-5 sm:p-6 space-y-5">
          {/* Sheet, Header Row & Import Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div>
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600 mb-1">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                Excel शीट निवडा
              </label>
              <select
                value={selectedSheet}
                onChange={(e) => handleSheetChange(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {sheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                डिफॉल्ट केंद्र (केंद्र रकाना नसल्यास)
              </label>
              <input
                type="text"
                value={defaultKendra}
                onChange={(e) => setDefaultKendra(e.target.value)}
                placeholder="SHIVARE MANGAON"
                className="w-full px-3 py-2 text-xs font-bold bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                अपलोड पद्धत (Mode)
              </label>
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'replace' | 'append')}
                className="w-full px-3 py-2 text-xs font-bold bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="replace">नवीन डेटा बदला (Replace)</option>
                <option value="append">सध्याच्या डेटामध्ये जोडा (Append)</option>
              </select>
            </div>
          </div>

          {/* Dynamic Column Mapping */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-[#dde6f2] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Columns3 className="w-4 h-4 text-blue-600" />
                डायनॅमिक रकाने जोडणी (Column Mapping)
              </h3>
              <span className="text-[11px] text-slate-500">
                हेडर रांग क्रमांक:{' '}
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, matrix.length)}
                  value={headerRowIdx + 1}
                  onChange={(e) =>
                    setHeaderRowIdx(Math.max(0, (Number(e.target.value) || 1) - 1))
                  }
                  className="w-12 px-1.5 py-0.5 text-center border border-slate-300 rounded-md font-bold text-slate-800"
                />
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {renderColSelect('अ नं', mapping.serialNo, (v) =>
                setMapping((m) => ({ ...m, serialNo: v }))
              )}
              {renderColSelect('केंद्र', mapping.kendra, (v) =>
                setMapping((m) => ({ ...m, kendra: v }))
              )}
              {renderColSelect('शाळेचे नाव', mapping.schoolOrKendra, (v) =>
                setMapping((m) => ({ ...m, schoolOrKendra: v }))
              )}
              {renderColSelect('शिक्षकाचे नाव *', mapping.teacherName, (v) =>
                setMapping((m) => ({ ...m, teacherName: v }))
              )}
              {renderColSelect('अपेक्षित कपात (जून 2025)', mapping.expectedTotal, (v) =>
                setMapping((m) => ({ ...m, expectedTotal: v }))
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SOCIETIES.map((soc, idx) =>
                renderColSelect(soc.shortName, mapping.societies[idx] ?? -1, (v) =>
                  setMapping((m) => {
                    const next = [...m.societies];
                    next[idx] = v;
                    return { ...m, societies: next };
                  })
                )
              )}
            </div>
          </div>

          {/* Preview Status & Sample Rows */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              {previewTeachers.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  {previewTeachers.length} शिक्षक नोंदी सापडल्या!
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-bold text-rose-600">
                  <AlertCircle className="w-4 h-4" />
                  अद्याप वैध शिक्षक नोंदी आढळल्या नाहीत — कृपया &ldquo;शिक्षकाचे नाव&rdquo; रकाना निवडा.
                </span>
              )}
              <span className="font-bold text-slate-700 tabular-nums">
                एकूण रक्कम: {formatINR(previewTotalAmount)}
              </span>
            </div>

            {previewTeachers.length > 0 && (
              <div className="tally-scroll overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="px-3 py-2 text-center">अ नं</th>
                      <th className="px-3 py-2 text-left">केंद्र</th>
                      <th className="px-3 py-2 text-left">शाळेचे नाव</th>
                      <th className="px-3 py-2 text-left">शिक्षकाचे नाव</th>
                      <th className="px-3 py-2 text-right">नोंदवलेली एकूण</th>
                      <th className="px-3 py-2 text-right">अपेक्षित कपात</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewTeachers.slice(0, 5).map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 text-center tabular-nums">{r.serialNo}</td>
                        <td className="px-3 py-2">{r.kendra}</td>
                        <td className="px-3 py-2">{r.schoolOrKendra}</td>
                        <td className="px-3 py-2 font-bold">{r.teacherName}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">
                          {formatINR(sumDeductions(r.deductions))}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatINR(r.expectedTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#dde6f2] border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            रद्द करा
          </button>
          <button
            type="button"
            disabled={previewTeachers.length === 0}
            onClick={() => {
              onImport({
                metadata: parsedResult.metadata,
                rows: parsedResult.rows,
                mode: importMode,
              });
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            डेटा अपलोड करा ({previewTeachers.length})
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

import { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Pencil,
  Search,
  Download,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  UserPlus,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  SOCIETIES,
  type CustomDeductionItem,
  type OtherDeductionRow,
} from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { formatINR, formatNumberIN } from '../utils/formatters';
import { OtherDeductionModal } from './OtherDeductionModal';

interface OtherDeductionsTableProps {
  rows: OtherDeductionRow[];
  expectedColumnTitle?: string;
  onAddRow: (data: {
    serialNo: string;
    schoolName: string;
    teacherName: string;
    deductions: number[];
    customDeductions: CustomDeductionItem[];
    expectedTotal: number;
  }) => void;
  onUpdateRow: (rowId: string, updater: (row: OtherDeductionRow) => OtherDeductionRow) => void;
  onDeleteRow: (rowId: string) => void;
  onNotify?: (text: string) => void;
  canFullEdit?: boolean;
  isAdmin?: boolean;
  societyNames?: string[];
  year?: number;
}

export function OtherDeductionsTable({
  rows,
  expectedColumnTitle = 'संस्था कपात जून 2025 खालील प्रमाणे आहे',
  onAddRow,
  onUpdateRow,
  onDeleteRow,
  onNotify,
  canFullEdit = true,
  isAdmin = true,
  societyNames,
  year = 2025,
}: OtherDeductionsTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingModalOpen, setIsAddingModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<OtherDeductionRow | null>(null);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.serialNo.toLowerCase().includes(q) ||
        r.schoolName.toLowerCase().includes(q) ||
        r.teacherName.toLowerCase().includes(q)
    );
  }, [rows, searchQuery]);

  const totals = useMemo(() => {
    const perSociety = new Array<number>(SOCIETIES.length).fill(0);
    let grandEntered = 0;
    let grandExpected = 0;
    let matchedCount = 0;
    let mismatchedCount = 0;

    for (const r of filteredRows) {
      const rowSum = sumDeductions(r.deductions, r.customDeductions);
      grandEntered += rowSum;
      grandExpected += r.expectedTotal;
      for (let i = 0; i < SOCIETIES.length; i++) {
        perSociety[i] += Number(r.deductions[i]) || 0;
      }
      if (rowSum === r.expectedTotal) matchedCount++;
      else mismatchedCount++;
    }

    return {
      perSociety,
      grandEntered,
      grandExpected,
      matchedCount,
      mismatchedCount,
    };
  }, [filteredRows]);

  const handleExportCsv = () => {
    const headers = [
      'अ नं',
      'शाळेचे नाव',
      'शिक्षकाचे नाव',
      ...SOCIETIES.map((s, idx) => societyNames?.[idx]?.trim() || s.name),
      'एकूण',
      'Tally Match',
      expectedColumnTitle,
    ];

    const dataRows = filteredRows.map((r) => {
      const rowSum = sumDeductions(r.deductions, r.customDeductions);
      const isMatch = rowSum === r.expectedTotal;
      return [
        r.serialNo,
        r.schoolName,
        r.teacherName,
        ...SOCIETIES.map((_, idx) => r.deductions[idx] ?? 0),
        rowSum,
        isMatch ? 'TRUE' : 'FALSE',
        r.expectedTotal,
      ];
    });

    const totalRow = [
      '',
      '',
      'एकूण बेरीज',
      ...totals.perSociety,
      totals.grandEntered,
      totals.grandEntered === totals.grandExpected ? 'TRUE' : 'FALSE',
      totals.grandExpected,
    ];

    const sheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows, totalRow]);
    const csv = XLSX.utils.sheet_to_csv(sheet);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `इतर_कपात_सारांश_${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`इतर कपात (${year}) CSV फाइल डाउनलोड झाली!`);
  };

  return (
    <div className="animate-fade-slide-up space-y-4">
      {/* Header & Controls (only when rows exist, matching मुख्य Excel शीट) */}
      {rows.length > 0 && (
        <div className="bg-[#dde6f2]/95 backdrop-blur-xs rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-600/20 shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  इतर कपात नोंद तक्ता
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  शाळा, शिक्षक आणि ९ पतसंस्थांची कपात रक्कम थेट रकान्यात किंवा मोडलद्वारे भरा
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="relative w-full sm:w-auto">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="शाळा किंवा शिक्षक शोधा..."
                  className="pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-[#dde6f2] focus:border-blue-500 focus:outline-none w-full sm:w-52 transition-colors"
                />
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV डाउनलोड
              </button>

              {canFullEdit && (
                <button
                  type="button"
                  onClick={() => setIsAddingModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  नवीन नोंद जोडा
                </button>
              )}
            </div>
          </div>

          {/* Quick Summary Strip */}
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold">
              एकूण नोंदी: <strong className="tabular-nums">{filteredRows.length}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 font-semibold">
              एकूण कपात: <strong className="tabular-nums">{formatINR(totals.grandEntered)}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 font-semibold">
              अपेक्षित कपात: <strong className="tabular-nums">{formatINR(totals.grandExpected)}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-semibold inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              जुळले: <strong className="tabular-nums">{totals.matchedCount}</strong>
            </span>
            {totals.mismatchedCount > 0 && (
              <span className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold inline-flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                फरक: <strong className="tabular-nums">{totals.mismatchedCount}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Editable Table or Empty State matching नवीन शिक्षक */}
      {rows.length === 0 ? (
        <div className="animate-fade-slide-up relative overflow-hidden bg-[#dde6f2] rounded-3xl border border-slate-200/90 shadow-lg shadow-slate-200/50 p-8 sm:p-12 text-center max-w-2xl mx-auto">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-blue-600/25 ring-4 ring-blue-50">
            <UserPlus className="w-8 h-8" />
          </div>
          <h2 className="mt-5 text-2xl font-extrabold text-slate-900 tracking-tight">
            नवीन इतर कपात नोंद सुरू करा
          </h2>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
            सध्या इतर कपात तक्ता रिकामा आहे. तुम्ही थेट नवीन शिक्षक व पतसंस्था कपात रक्कम जोडू शकता.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-600">
            <span className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200">
              १. नवीन नोंद जोडा
            </span>
            <span className="text-slate-400">→</span>
            <span className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200">
              २. ९ पतसंस्था कपात भरा
            </span>
            <span className="text-slate-400">→</span>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              ३. Tally Match व सेव्ह
            </span>
          </div>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setIsAddingModalOpen(true)}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              नवीन नोंद जोडा
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#dde6f2] rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="tally-scroll overflow-x-auto max-h-[68vh]">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-20">
                <tr className="bg-slate-900 text-white">
                  <th className="px-2.5 py-3 text-center font-bold border-r border-slate-700 min-w-[68px]">
                    अ नं
                  </th>
                  <th className="px-3 py-3 text-left font-bold border-r border-slate-700 min-w-[170px]">
                    शाळेचे नाव
                  </th>
                  <th className="px-3 py-3 text-left font-bold border-r border-slate-700 min-w-[190px]">
                    शिक्षकाचे नाव
                  </th>
                  {SOCIETIES.map((soc, idx) => {
                    const socName = societyNames?.[idx]?.trim() || soc.name;
                    return (
                    <th
                      key={soc.id}
                      className="px-2.5 py-3 text-right font-semibold border-r border-slate-700 min-w-[125px] leading-snug"
                      title={socName}
                    >
                      {socName}
                    </th>
                    );
                  })}
                  <th className="px-3 py-3 text-right font-bold border-r border-slate-700 bg-indigo-950 min-w-[100px]">
                    एकूण
                  </th>
                  <th className="px-3 py-3 text-center font-bold border-r border-slate-700 bg-slate-800 min-w-[115px]">
                    Tally Match
                  </th>
                  <th className="px-3 py-3 text-right font-bold border-r border-slate-700 bg-amber-950 min-w-[165px] leading-snug">
                    {expectedColumnTitle}
                  </th>
                  <th className="px-2 py-3 text-center font-bold min-w-[80px]">
                    कृती
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="py-8 text-center text-slate-500">
                      शोधलेल्या नावाची नोंद सापडली नाही.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const rowSum = sumDeductions(row.deductions, row.customDeductions);
                    const isMatch = rowSum === row.expectedTotal;
                    const diff = row.expectedTotal - rowSum;

                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-blue-50/30 transition-colors"
                      >
                        {/* अ नं */}
                        <td className="p-1.5 border-r border-slate-200">
                          <input
                            type="text"
                            value={row.serialNo}
                            onChange={(e) =>
                              onUpdateRow(row.id, (r) => ({
                                ...r,
                                serialNo: e.target.value,
                              }))
                            }
                            placeholder="१"
                            className="w-full text-center px-1.5 py-1.5 rounded-md border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-[#dde6f2] bg-transparent focus:outline-none tabular-nums font-medium text-slate-700"
                          />
                        </td>

                        {/* शाळेचे नाव */}
                        <td className="p-1.5 border-r border-slate-200">
                          <input
                            type="text"
                            value={row.schoolName}
                            onChange={(e) =>
                              onUpdateRow(row.id, (r) => ({
                                ...r,
                                schoolName: e.target.value,
                              }))
                            }
                            placeholder="शाळेचे नाव भरा..."
                            className="w-full px-2 py-1.5 rounded-md border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-[#dde6f2] bg-transparent focus:outline-none text-slate-800"
                          />
                        </td>

                        {/* शिक्षकाचे नाव */}
                        <td className="p-1.5 border-r border-slate-200">
                          <input
                            type="text"
                            value={row.teacherName}
                            onChange={(e) =>
                              onUpdateRow(row.id, (r) => ({
                                ...r,
                                teacherName: e.target.value,
                              }))
                            }
                            placeholder="शिक्षकाचे नाव भरा..."
                            className="w-full px-2 py-1.5 rounded-md border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-[#dde6f2] bg-transparent focus:outline-none font-semibold text-slate-900"
                          />
                        </td>

                        {/* 9 Societies */}
                        {SOCIETIES.map((soc, idx) => {
                          const val = row.deductions[idx] ?? 0;
                          return (
                            <td
                              key={soc.id}
                              className={`p-1.5 border-r border-slate-200 ${
                                val > 0 ? 'bg-emerald-50/35' : ''
                              }`}
                            >
                              <input
                                type="number"
                                min={0}
                                value={val === 0 ? '' : val}
                                placeholder="0"
                                onChange={(e) => {
                                  const nextVal = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  onUpdateRow(row.id, (r) => {
                                    const next = [...r.deductions];
                                    next[idx] = nextVal;
                                    return { ...r, deductions: next };
                                  });
                                }}
                                className={`w-full text-right px-2 py-1.5 rounded-md border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-[#dde6f2] bg-transparent focus:outline-none tabular-nums ${
                                  val > 0
                                    ? 'font-bold text-slate-900'
                                    : 'text-slate-400'
                                }`}
                              />
                            </td>
                          );
                        })}

                        {/* एकूण */}
                        <td className="px-3 py-2 text-right font-extrabold text-indigo-800 bg-indigo-50/40 border-r border-slate-200 tabular-nums whitespace-nowrap">
                          <div>{formatNumberIN(rowSum)}</div>
                          {(row.customDeductions?.length ?? 0) > 0 && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                              +{row.customDeductions!.length} इतर संस्था
                            </span>
                          )}
                        </td>

                        {/* Tally Match */}
                        <td className="px-2 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                          {isMatch ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              TRUE
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 tabular-nums"
                              title={`फरक: ${formatINR(Math.abs(diff))}`}
                            >
                              <AlertCircle className="w-3 h-3" />
                              FALSE ({diff > 0 ? `+${formatNumberIN(diff)}` : formatNumberIN(diff)})
                            </span>
                          )}
                        </td>

                        {/* अपेक्षित कपात */}
                        <td
                          className="p-1.5 border-r border-slate-200 bg-amber-50/35"
                          title={!isAdmin ? 'ही रक्कम फक्त अ‍ॅडमिन बदलू शकतो' : undefined}
                        >
                          {!isAdmin ? (
                            <span className="block text-right px-2 py-1.5 tabular-nums font-bold text-slate-900 select-none">
                              {formatNumberIN(row.expectedTotal)}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              value={row.expectedTotal === 0 ? '' : row.expectedTotal}
                              placeholder="0"
                              onChange={(e) => {
                                const nextExpected = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                onUpdateRow(row.id, (r) => ({
                                  ...r,
                                  expectedTotal: nextExpected,
                                }));
                              }}
                              className="w-full text-right px-2 py-1.5 rounded-md border border-transparent hover:border-amber-300 focus:border-amber-500 focus:bg-[#dde6f2] bg-transparent focus:outline-none tabular-nums font-bold text-slate-900 disabled:hover:border-transparent"
                            />
                          )}
                        </td>

                        {/* Edit & Delete */}
                        <td className="px-2 py-1.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingRow(row)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                              title="तपशील संपादित करा"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {canFullEdit && (
                              <button
                                type="button"
                                onClick={() => onDeleteRow(row.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="ही नोंद हटवा"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>

              {filteredRows.length > 0 && (
                <tfoot className="sticky bottom-0 z-10">
                  <tr className="bg-slate-900 text-white font-bold">
                    <td className="px-2.5 py-3 text-center border-r border-slate-700" colSpan={3}>
                      एकूण बेरीज ({filteredRows.length} नोंदी)
                    </td>
                    {totals.perSociety.map((socTotal, idx) => (
                      <td
                        key={SOCIETIES[idx].id}
                        className="px-2.5 py-3 text-right border-r border-slate-700 tabular-nums"
                      >
                        {formatNumberIN(socTotal)}
                      </td>
                    ))}
                    <td className="px-3 py-3 text-right border-r border-slate-700 bg-indigo-950 text-cyan-300 tabular-nums">
                      {formatNumberIN(totals.grandEntered)}
                    </td>
                    <td className="px-2 py-3 text-center border-r border-slate-700 bg-slate-800">
                      {totals.grandEntered === totals.grandExpected ? (
                        <span className="text-emerald-400 text-[11px]">TRUE</span>
                      ) : (
                        <span className="text-rose-400 text-[11px]">FALSE</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right border-r border-slate-700 bg-amber-950 text-amber-200 tabular-nums">
                      {formatNumberIN(totals.grandExpected)}
                    </td>
                    <td className="px-2 py-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Add New Modal (matching नवीन शिक्षक) */}
      {isAddingModalOpen && (
        <OtherDeductionModal
          row={null}
          isNew
          defaultSerialNo={String(rows.length + 1)}
          expectedColumnTitle={expectedColumnTitle}
          societyNames={societyNames}
          onClose={() => setIsAddingModalOpen(false)}
          onSave={(data) => {
            onAddRow(data);
            onNotify?.(`"${data.teacherName}" यांची इतर कपात नोंद जोडली!`);
          }}
        />
      )}

      {/* Edit Existing Modal */}
      {editingRow && (
        <OtherDeductionModal
          row={editingRow}
          expectedColumnTitle={expectedColumnTitle}
          societyNames={societyNames}
          canFullEdit={canFullEdit}
          isAdmin={isAdmin}
          onClose={() => setEditingRow(null)}
          onSave={(data) => {
            onUpdateRow(editingRow.id, (r) => ({
              ...r,
              serialNo: data.serialNo,
              schoolName: data.schoolName,
              teacherName: data.teacherName,
              deductions: data.deductions,
              customDeductions: data.customDeductions,
              expectedTotal: data.expectedTotal,
            }));
            onNotify?.(`"${data.teacherName}" यांची माहिती अपडेट झाली!`);
          }}
          onDelete={(id) => onDeleteRow(id)}
        />
      )}
    </div>
  );
}

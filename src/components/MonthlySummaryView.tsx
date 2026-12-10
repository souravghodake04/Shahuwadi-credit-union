import { useMemo } from 'react';
import {
  CalendarDays,
  IndianRupee,
  Download,
  ArrowRight,
  Users,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  MONTHS,
  type MonthId,
  type OtherDeductionRow,
  type PatsansthaRow,
} from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { formatINR, formatNumberIN, toMarathiDigits } from '../utils/formatters';

export interface MonthSheetSlice {
  rows: PatsansthaRow[];
  otherDeductions?: OtherDeductionRow[];
}

interface MonthlySummaryViewProps {
  year?: number;
  years?: readonly number[];
  onChangeYear?: (year: number) => void;
  activeMonth: MonthId;
  monthsData: Record<MonthId, MonthSheetSlice>;
  onSelectMonth: (monthId: MonthId) => void;
  onNotify?: (text: string) => void;
}

export function MonthlySummaryView({
  year = 2025,
  years = [2024, 2025, 2026, 2027, 2028, 2029, 2030],
  onChangeYear,
  activeMonth,
  monthsData,
  onSelectMonth,
  onNotify,
}: MonthlySummaryViewProps) {
  const monthStats = useMemo(() => {
    return MONTHS.map((m) => {
      const slice = monthsData[m.id];
      const rows = slice?.rows ?? [];
      const otherRows = slice?.otherDeductions ?? [];

      const teacherRows = rows.filter((r) => r.kind === 'teacher');
      let mainEntered = 0;
      let mainExpected = 0;
      for (const r of teacherRows) {
        mainEntered += sumDeductions(r.deductions, r.customDeductions);
        mainExpected += r.expectedTotal;
      }

      let otherEntered = 0;
      let otherExpected = 0;
      for (const r of otherRows) {
        otherEntered += sumDeductions(r.deductions, r.customDeductions);
        otherExpected += r.expectedTotal;
      }

      const totalSpent = mainEntered + otherEntered;
      const totalExpected = mainExpected + otherExpected;
      const entryCount = teacherRows.length + otherRows.length;

      return {
        month: m,
        entryCount,
        teacherCount: teacherRows.length,
        otherCount: otherRows.length,
        mainEntered,
        otherEntered,
        totalSpent,
        totalExpected,
      };
    });
  }, [monthsData]);

  const annualTotals = useMemo(() => {
    return monthStats.reduce(
      (acc, item) => ({
        entryCount: acc.entryCount + item.entryCount,
        mainEntered: acc.mainEntered + item.mainEntered,
        otherEntered: acc.otherEntered + item.otherEntered,
        totalSpent: acc.totalSpent + item.totalSpent,
        totalExpected: acc.totalExpected + item.totalExpected,
      }),
      {
        entryCount: 0,
        mainEntered: 0,
        otherEntered: 0,
        totalSpent: 0,
        totalExpected: 0,
      }
    );
  }, [monthStats]);

  const activeMonthsCount = monthStats.filter((m) => m.totalSpent > 0).length;

  const handleExportCsv = () => {
    const headers = [
      'अ नं',
      'महिना',
      'Month',
      'एकूण नोंदी',
      'मुख्य शीट खर्च (₹)',
      'इतर कपात खर्च (₹)',
      'एकूण खर्च झालेली रक्कम (₹)',
      'अपेक्षित रक्कम (₹)',
    ];

    const dataRows = monthStats.map((item) => [
      item.month.number,
      item.month.nameMr,
      item.month.nameEn,
      item.entryCount,
      item.mainEntered,
      item.otherEntered,
      item.totalSpent,
      item.totalExpected,
    ]);

    const footerRow = [
      '',
      'वार्षिक एकूण (१२ महिने)',
      'Annual Total',
      annualTotals.entryCount,
      annualTotals.mainEntered,
      annualTotals.otherEntered,
      annualTotals.totalSpent,
      annualTotals.totalExpected,
    ];

    const sheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows, footerRow]);
    const csv = XLSX.utils.sheet_to_csv(sheet);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `१२_महिने_खर्च_सारांश_${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`${toMarathiDigits(year)} चा १२ महिन्यांचा खर्च सारांश CSV डाउनलोड झाला!`);
  };

  return (
    <div className="animate-fade-slide-up space-y-6">
      {/* Annual Summary Header Card */}
      <div className="bg-white/95 backdrop-blur-xs rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-md shadow-slate-200/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-600/20 shrink-0">
              <CalendarDays className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                १२ महिने खर्च व कपात सारांश — {toMarathiDigits(year)} (जानेवारी ते डिसेंबर)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                प्रत्येक महिन्यात किती पैसे खर्च झाले ते पहा आणि कोणत्याही महिन्यावर क्लिक करून त्या महिन्याच्या नोंदी उघडा
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            {onChangeYear && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 text-white shadow-sm">
                <button
                  type="button"
                  disabled={years.indexOf(year) <= 0}
                  onClick={() => {
                    const idx = years.indexOf(year);
                    if (idx > 0) onChangeYear(years[idx - 1]);
                  }}
                  title="मागील वर्ष"
                  className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-xs font-extrabold tracking-wide tabular-nums">
                  {toMarathiDigits(year)} ({year})
                </span>
                <button
                  type="button"
                  disabled={years.indexOf(year) === -1 || years.indexOf(year) >= years.length - 1}
                  onClick={() => {
                    const idx = years.indexOf(year);
                    if (idx >= 0 && idx < years.length - 1) onChangeYear(years[idx + 1]);
                  }}
                  title="पुढील वर्ष"
                  className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              १२ महिने सारांश CSV
            </button>
          </div>
        </div>

        {/* Annual KPI Strip */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-blue-950 text-white shadow-sm">
            <p className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wider">
              वार्षिक एकूण खर्च (१२ महिने)
            </p>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
              {formatINR(annualTotals.totalSpent)}
            </p>
            <p className="mt-1 text-[11px] text-slate-300">
              {activeMonthsCount} / १२ महिन्यांत नोंद आहे
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
            <p className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider">
              मुख्य शीट खर्च
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-indigo-950 tabular-nums">
              {formatINR(annualTotals.mainEntered)}
            </p>
            <p className="mt-1 text-[11px] text-indigo-600">
              सर्व १२ महिन्यांची मुख्य कपात
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-cyan-50/70 border border-cyan-100">
            <p className="text-[11px] font-semibold text-cyan-700 uppercase tracking-wider">
              इतर कपात खर्च
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-cyan-950 tabular-nums">
              {formatINR(annualTotals.otherEntered)}
            </p>
            <p className="mt-1 text-[11px] text-cyan-700">
              सर्व १२ महिन्यांची इतर कपात
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-100">
            <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
              अपेक्षित वार्षिक रक्कम
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-amber-950 tabular-nums">
              {formatINR(annualTotals.totalExpected)}
            </p>
            <p className="mt-1 text-[11px] text-amber-700">
              एकूण {formatNumberIN(annualTotals.entryCount)} नोंदी
            </p>
          </div>
        </div>

        {/* 12 Month Cards Grid */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {monthStats.map((item) => {
            const isActive = item.month.id === activeMonth;
            const sharePct =
              annualTotals.totalSpent > 0
                ? (item.totalSpent / annualTotals.totalSpent) * 100
                : 0;

            return (
              <div
                key={item.month.id}
                onClick={() => onSelectMonth(item.month.id)}
                className={`group relative rounded-2xl border p-4 transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20 shadow-md'
                    : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center tabular-nums ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.month.number}
                      </span>
                      <h3 className="font-extrabold text-slate-900 text-base">
                        {item.month.nameMr}
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 ml-8">
                      {item.month.nameEn}
                    </p>
                  </div>

                  {isActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                      <CheckCircle2 className="w-3 h-3" />
                      निवडलेला
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">
                      उघडा <ArrowRight className="w-3 h-3" />
                    </span>
                  )}
                </div>

                <div className="mt-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    खर्च झालेली रक्कम
                  </p>
                  <p
                    className={`text-2xl font-extrabold tabular-nums mt-0.5 ${
                      item.totalSpent > 0 ? 'text-slate-900' : 'text-slate-300'
                    }`}
                  >
                    {formatINR(item.totalSpent)}
                  </p>
                </div>

                {/* Share Bar */}
                <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isActive ? 'bg-blue-600' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, sharePct)}%` }}
                  />
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-slate-400" />
                    {item.entryCount} नोंदी
                  </span>
                  <span className="tabular-nums font-semibold">
                    {sharePct.toFixed(1)}%
                  </span>
                </div>

                {item.totalSpent > 0 && (
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                    <span>मुख्य: {formatINR(item.mainEntered)}</span>
                    <span>इतर: {formatINR(item.otherEntered)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 12-Month Comparison Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-blue-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              प्रत्येक महिन्याचा खर्च तपशील (१२ महिने)
            </h3>
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg tabular-nums">
            वार्षिक एकूण: {formatINR(annualTotals.totalSpent)}
          </span>
        </div>

        <div className="tally-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700 w-16">
                  अ नं
                </th>
                <th className="px-4 py-3 text-left font-bold border-r border-slate-700">
                  महिना
                </th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700">
                  एकूण नोंदी
                </th>
                <th className="px-4 py-3 text-right font-bold border-r border-slate-700">
                  मुख्य शीट खर्च
                </th>
                <th className="px-4 py-3 text-right font-bold border-r border-slate-700">
                  इतर कपात खर्च
                </th>
                <th className="px-4 py-3 text-right font-bold border-r border-slate-700 bg-indigo-950">
                  एकूण खर्च झालेली रक्कम
                </th>
                <th className="px-4 py-3 text-right font-bold border-r border-slate-700 bg-amber-950">
                  अपेक्षित रक्कम
                </th>
                <th className="px-3 py-3 text-center font-bold">कृती</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {monthStats.map((item) => {
                const isActive = item.month.id === activeMonth;
                return (
                  <tr
                    key={item.month.id}
                    className={`transition-colors ${
                      isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-2.5 text-center font-semibold text-slate-500 border-r border-slate-200 tabular-nums">
                      {item.month.number}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      <span>{item.month.nameMr}</span>
                      <span className="ml-2 text-[11px] font-normal text-slate-400">
                        ({item.month.nameEn})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-slate-700 border-r border-slate-200 tabular-nums">
                      {item.entryCount}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-800 border-r border-slate-200 tabular-nums">
                      {item.mainEntered > 0 ? formatINR(item.mainEntered) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-800 border-r border-slate-200 tabular-nums">
                      {item.otherEntered > 0 ? formatINR(item.otherEntered) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-extrabold text-emerald-700 bg-emerald-50/30 border-r border-slate-200 tabular-nums">
                      {formatINR(item.totalSpent)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900 border-r border-slate-200 tabular-nums">
                      {item.totalExpected > 0 ? formatINR(item.totalExpected) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectMonth(item.month.id)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-800'
                        }`}
                      >
                        {isActive ? 'सक्रिय' : 'उघडा'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold">
                <td className="px-4 py-3 border-r border-slate-700" colSpan={2}>
                  वार्षिक एकूण बेरीज (१२ महिने)
                </td>
                <td className="px-3 py-3 text-center border-r border-slate-700 tabular-nums">
                  {formatNumberIN(annualTotals.entryCount)}
                </td>
                <td className="px-4 py-3 text-right border-r border-slate-700 tabular-nums">
                  {formatINR(annualTotals.mainEntered)}
                </td>
                <td className="px-4 py-3 text-right border-r border-slate-700 tabular-nums">
                  {formatINR(annualTotals.otherEntered)}
                </td>
                <td className="px-4 py-3 text-right border-r border-slate-700 bg-indigo-950 text-cyan-300 tabular-nums">
                  {formatINR(annualTotals.totalSpent)}
                </td>
                <td className="px-4 py-3 text-right border-r border-slate-700 bg-amber-950 text-amber-200 tabular-nums">
                  {formatINR(annualTotals.totalExpected)}
                </td>
                <td className="px-3 py-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

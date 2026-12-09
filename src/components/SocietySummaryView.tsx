import { useState } from 'react';
import {
  Landmark,
  Users,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import type { PatsansthaRow, SocietyDef } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import {
  exportAllSocietiesTotalsPdf,
  exportSingleSocietyTotalPdf,
} from '../utils/pdfExport';
import { formatINR, formatNumberIN } from '../utils/formatters';

interface SocietySummaryViewProps {
  rows: PatsansthaRow[];
  sheetTitle: string;
  monthYearLabel?: string;
  onEditRowModal: (row: PatsansthaRow) => void;
  onNotify?: (text: string) => void;
}

export function SocietySummaryView({
  rows,
  sheetTitle,
  monthYearLabel = 'जून २०२५',
  onEditRowModal,
  onNotify,
}: SocietySummaryViewProps) {
  // Default-expand societies that already have entered amounts so amounts are visible immediately
  const [collapsedMap, setCollapsedMap] = useState<Record<number, boolean>>({});

  const teacherRows = rows.filter((r) => r.kind === 'teacher');

  const stats = SOCIETIES.map((soc) => {
    const contributors = teacherRows
      .filter((r) => r.deductions[soc.index] > 0)
      .map((r) => ({
        row: r,
        amount: r.deductions[soc.index],
      }));

    const total = contributors.reduce((acc, c) => acc + c.amount, 0);
    return {
      society: soc,
      total,
      memberCount: contributors.length,
      contributors,
    };
  });

  const enteredTeachers = teacherRows.filter(
    (r) => sumDeductions(r.deductions, r.customDeductions) > 0
  );
  const grandEntered = stats.reduce((acc, s) => acc + s.total, 0);

  const toggleCard = (socIndex: number, hasContributors: boolean) => {
    setCollapsedMap((prev) => {
      const currentExpanded =
        prev[socIndex] !== undefined ? !prev[socIndex] : hasContributors;
      return { ...prev, [socIndex]: currentExpanded };
    });
  };

  const handleDownloadAllTotalsPdf = () => {
    exportAllSocietiesTotalsPdf(rows, sheetTitle, monthYearLabel);
    onNotify?.('सर्व ९ पतसंस्था एकूण रक्कम PDF तयार झाली!');
  };

  const handleDownloadSocietyTotalPdf = (
    e: React.MouseEvent,
    soc: SocietyDef
  ) => {
    e.stopPropagation();
    exportSingleSocietyTotalPdf(soc, rows, sheetTitle, monthYearLabel);
    onNotify?.(`"${soc.name}" एकूण रक्कम PDF तयार झाली!`);
  };

  return (
    <div className="animate-fade-slide-up space-y-6">
      {/* Top 9 Society Cards Section */}
      <div className="bg-white/95 backdrop-blur-xs rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-md shadow-slate-200/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              सर्व ९ पतसंस्थांचा एकत्रित सारांश (Credit Society Summary)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              प्रत्येक पतसंस्थेची स्वतंत्र एकूण रक्कम PDF डाउनलोड करा आणि नोंदवलेली रक्कम (Entered Amount) थेट पहा
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadAllTotalsPdf}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              ९ पतसंस्था एकूण रक्कम PDF
            </button>

            <div className="px-4 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-right">
              <p className="text-[11px] font-medium text-indigo-600">सर्व पतसंस्था एकूण संकलन</p>
              <p className="text-lg font-extrabold text-indigo-900 tabular-nums">
                {formatINR(grandEntered)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {stats.map((item) => {
            const sharePct = grandEntered > 0 ? (item.total / grandEntered) * 100 : 0;
            const hasContributors = item.contributors.length > 0;
            const isExpanded =
              collapsedMap[item.society.index] !== undefined
                ? !collapsedMap[item.society.index]
                : hasContributors;

            return (
              <div
                key={item.society.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/50 overflow-hidden flex flex-col shadow-2xs"
              >
                <div
                  onClick={() => toggleCard(item.society.index, hasContributors)}
                  className="p-4 bg-white cursor-pointer hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="p-2 rounded-xl text-white shrink-0"
                        style={{ backgroundColor: item.society.color }}
                      >
                        <Landmark className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 text-sm leading-snug">
                          {item.society.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> {item.memberCount} सभासद शिक्षक
                        </p>
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      {formatINR(item.total)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {sharePct.toFixed(1)}% वाटा
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, sharePct)}%`,
                        backgroundColor: item.society.color,
                      }}
                    />
                  </div>

                  {/* Per-Society Total PDF Action Bar */}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {hasContributors
                        ? `${item.memberCount} शिक्षकांची रक्कम नोंदवली आहे`
                        : 'अद्याप रक्कम नोंदवलेली नाही'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) =>
                        handleDownloadSocietyTotalPdf(e, item.society)
                      }
                      title="फक्त एकूण रक्कम PDF काढा"
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                        hasContributors
                          ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-2xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      PDF डाउनलोड
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 p-3 bg-slate-50 max-h-60 overflow-y-auto tally-scroll">
                    {item.contributors.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">
                        या पतसंस्थेसाठी अद्याप कोणतीही रक्कम नोंदवलेली नाही.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-200/70 text-xs">
                        {item.contributors.map(({ row, amount }) => (
                          <li
                            key={row.id}
                            onClick={() => onEditRowModal(row)}
                            className="py-2 flex items-center justify-between gap-2 hover:bg-white px-2 rounded-lg cursor-pointer transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-800 truncate">
                                {row.serialNo ? `${row.serialNo}. ` : ''}
                                {row.teacherName}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {row.kendra} • {row.schoolOrKendra}
                              </p>
                            </div>
                            <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md tabular-nums shrink-0">
                              {formatINR(amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Already Entered Deductions Overview Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              आधीच नोंदवलेल्या रकमांचा तपशील (Already Entered Amounts — {enteredTeachers.length} शिक्षक)
            </h3>
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg tabular-nums">
            एकूण नोंदवलेली रक्कम: {formatINR(grandEntered)}
          </span>
        </div>

        <div className="tally-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="px-3 py-2.5 text-center font-bold border-r border-slate-700">अ नं</th>
                <th className="px-3 py-2.5 text-left font-bold border-r border-slate-700">केंद्र</th>
                <th className="px-3 py-2.5 text-left font-bold border-r border-slate-700">शिक्षकाचे नाव</th>
                {SOCIETIES.map((soc) => (
                  <th
                    key={soc.id}
                    className="px-2.5 py-2.5 text-right font-semibold border-r border-slate-700 min-w-[100px]"
                    title={soc.name}
                  >
                    {soc.shortName}
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right font-bold border-r border-slate-700 bg-indigo-950">
                  एकूण नोंदवलेली
                </th>
                <th className="px-3 py-2.5 text-right font-bold bg-amber-950">अपेक्षित कपात</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-8 text-center text-slate-500">
                    अद्याप कोणत्याही शिक्षकाची पतसंस्था कपात रक्कम नोंदवलेली नाही.
                  </td>
                </tr>
              ) : (
                enteredTeachers.map((r) => {
                  const total = sumDeductions(r.deductions, r.customDeductions);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => onEditRowModal(r)}
                      className="hover:bg-indigo-50/50 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2 text-center text-slate-500 border-r border-slate-200 tabular-nums">
                        {r.serialNo || '—'}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-700 border-r border-slate-200 whitespace-nowrap">
                        {r.kendra}
                      </td>
                      <td className="px-3 py-2 font-bold text-indigo-700 border-r border-slate-200 whitespace-nowrap">
                        {r.teacherName}
                      </td>
                      {r.deductions.map((val, idx) => (
                        <td
                          key={idx}
                          className={`px-2.5 py-2 text-right tabular-nums border-r border-slate-200 ${
                            val > 0 ? 'font-bold text-slate-900 bg-emerald-50/40' : 'text-slate-300'
                          }`}
                        >
                          {val > 0 ? formatNumberIN(val) : '—'}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right font-extrabold text-emerald-700 border-r border-slate-200 tabular-nums">
                        {formatNumberIN(total)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                        {formatNumberIN(r.expectedTotal)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

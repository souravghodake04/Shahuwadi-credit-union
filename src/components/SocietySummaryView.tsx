import { useMemo, useState } from 'react';
import {
  Landmark,
  Users,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Pencil,
  Check,
  X,
  Search,
  Eye,
  EyeOff,
  Plus,
} from 'lucide-react';
import type { PatsansthaRow, SocietyDef } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import {
  exportAllSocietiesTotalsPdf,
  exportSingleSocietyTotalPdf,
} from '../utils/pdfExport';
import { formatINR, formatNumberIN, toMarathiDigits } from '../utils/formatters';

function toMarathiCount(n: number): string {
  return toMarathiDigits(n);
}

interface SocietySummaryViewProps {
  rows: PatsansthaRow[];
  societyNames?: string[];
  extraSocieties?: SocietyDef[];
  sheetTitle: string;
  monthYearLabel?: string;
  onEditRowModal: (row: PatsansthaRow) => void;
  onUpdateCell?: (rowId: string, societyIndex: number, value: number) => void;
  onUpdateTeacherName?: (rowId: string, teacherName: string) => void;
  onUpdateSocietyName?: (index: number, name: string) => void;
  onAddSociety?: (name: string) => void;
  isAdmin?: boolean;
  hiddenSocieties?: boolean[];
  onToggleHideSociety?: (index: number) => void;
  onNotify?: (text: string) => void;
}

export function SocietySummaryView({
  rows,
  societyNames,
  extraSocieties = [],
  sheetTitle,
  monthYearLabel = 'जून २०२५',
  onEditRowModal,
  onUpdateCell,
  onUpdateTeacherName,
  onUpdateSocietyName,
  onAddSociety,
  isAdmin = false,
  hiddenSocieties,
  onToggleHideSociety,
  onNotify,
}: SocietySummaryViewProps) {
  // Default-expand societies that already have entered amounts so amounts are visible immediately
  const [collapsedMap, setCollapsedMap] = useState<Record<number, boolean>>({});
  const [editingSocIndex, setEditingSocIndex] = useState<number | null>(null);
  const [editingSocValue, setEditingSocValue] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [isAddingSociety, setIsAddingSociety] = useState(false);
  const [newSocietyName, setNewSocietyName] = useState('');

  const effectiveSocieties = useMemo(
    () => [
      ...SOCIETIES.map((soc, idx) => ({
        ...soc,
        name: societyNames?.[idx]?.trim() || soc.name,
      })),
      ...extraSocieties,
    ],
    [societyNames, extraSocieties]
  );

  const teacherRows = rows.filter((r) => r.kind === 'teacher');

  const stats = effectiveSocieties.map((soc) => {
    const contributors = teacherRows
      .filter((r) => (r.deductions[soc.index] ?? 0) > 0)
      .map((r) => ({
        row: r,
        amount: r.deductions[soc.index] ?? 0,
      }));

    const total = contributors.reduce((acc, c) => acc + c.amount, 0);
    return {
      society: soc,
      total,
      memberCount: contributors.length,
      contributors,
    };
  });

  const enteredTeachers = useMemo(() => {
    const base = teacherRows.filter(
      (r) => sumDeductions(r.deductions, r.customDeductions, hiddenSocieties) > 0
    );
    const q = tableSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.teacherName.toLowerCase().includes(q) ||
        r.kendra.toLowerCase().includes(q) ||
        r.schoolOrKendra.toLowerCase().includes(q) ||
        r.serialNo.toLowerCase().includes(q)
    );
  }, [teacherRows, tableSearch, hiddenSocieties]);
  const grandEntered = stats.reduce(
    (acc, s) => (hiddenSocieties?.[s.society.index] ? acc : acc + s.total),
    0
  );

  const visibleSocieties = useMemo(
    () => effectiveSocieties.filter((_, idx) => !hiddenSocieties?.[idx]),
    [effectiveSocieties, hiddenSocieties]
  );

  const visibleStats = isAdmin
    ? stats
    : stats.filter((item) => !hiddenSocieties?.[item.society.index]);
  const hiddenCount = hiddenSocieties?.filter(Boolean).length ?? 0;

  const toggleCard = (socIndex: number, hasContributors: boolean) => {
    setCollapsedMap((prev) => {
      const currentExpanded =
        prev[socIndex] !== undefined ? !prev[socIndex] : hasContributors;
      return { ...prev, [socIndex]: currentExpanded };
    });
  };

  const handleDownloadAllTotalsPdf = () => {
    exportAllSocietiesTotalsPdf(
      rows,
      sheetTitle,
      monthYearLabel,
      societyNames,
      extraSocieties,
      hiddenSocieties
    );
    onNotify?.(`सर्व ${visibleSocieties.length} पतसंस्था एकूण रक्कम PDF तयार झाली!`);
  };

  const handleConfirmAddSociety = () => {
    const trimmed = newSocietyName.trim();
    if (!trimmed) return;
    onAddSociety?.(trimmed);
    setNewSocietyName('');
    setIsAddingSociety(false);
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
      <div className="bg-[#dde6f2]/95 backdrop-blur-xs rounded-3xl border border-indigo-200/80 p-5 sm:p-6 shadow-md shadow-slate-900/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              सर्व {toMarathiCount(effectiveSocieties.length)} पतसंस्थांचा एकत्रित सारांश (Credit Society Summary)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              प्रत्येक पतसंस्थेची स्वतंत्र एकूण रक्कम PDF डाउनलोड करा, नवीन पतसंस्था जोडा आणि नोंदवलेली रक्कम थेट पहा
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onAddSociety && (
              <button
                type="button"
                onClick={() => setIsAddingSociety((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                  isAddingSociety
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white ring-2 ring-indigo-300'
                    : 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white'
                }`}
              >
                {isAddingSociety ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    बंद करा
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    नवीन पतसंस्था जोडा
                  </>
                )}
              </button>
            )}
            {hiddenCount > 0 && (
              <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold inline-flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5" />
                {hiddenCount} पतसंस्था लपवल्या
              </span>
            )}
            <button
              type="button"
              onClick={handleDownloadAllTotalsPdf}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              {toMarathiCount(visibleSocieties.length)} पतसंस्था एकूण रक्कम PDF
            </button>

            <div className="px-4 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-right">
              <p className="text-[11px] font-medium text-indigo-600">सर्व पतसंस्था एकूण संकलन</p>
              <p className="text-lg font-extrabold text-indigo-900 tabular-nums">
                {formatINR(grandEntered)}
              </p>
            </div>
          </div>
        </div>

        {/* Attractive Expandable Panel for Adding a New Society */}
        {isAddingSociety && onAddSociety && (
          <div className="mt-4 animate-fade-slide-up rounded-2xl border border-indigo-200/80/90 bg-gradient-to-r from-indigo-50/90 via-blue-50/80 to-cyan-50/80 p-4 sm:p-5 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/25 shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    नवीन पतसंस्था जोडा
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    येथे जोडलेली पतसंस्था मुख्य Tally शीट, सारांश आणि Excel डाउनलोडमध्ये आपोआप समाविष्ट होईल.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-xl">
                <div className="relative flex-1">
                  <Landmark className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={newSocietyName}
                    onChange={(e) => setNewSocietyName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirmAddSociety();
                      } else if (e.key === 'Escape') {
                        setIsAddingSociety(false);
                        setNewSocietyName('');
                      }
                    }}
                    placeholder="उदा. श्री हनुमान पतसंस्था शाहूवाडी..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm font-semibold text-slate-900 bg-[#dde6f2] border border-indigo-200/80 rounded-xl shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!newSocietyName.trim()}
                    onClick={handleConfirmAddSociety}
                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    पतसंस्था जोडा
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingSociety(false);
                      setNewSocietyName('');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#dde6f2] hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    रद्द करा
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-start">
          {visibleStats.map((item) => {
            const sharePct = grandEntered > 0 ? (item.total / grandEntered) * 100 : 0;
            const hasContributors = item.contributors.length > 0;
            const isHidden = Boolean(hiddenSocieties?.[item.society.index]);
            const isExpanded =
              collapsedMap[item.society.index] !== undefined
                ? !collapsedMap[item.society.index]
                : hasContributors;

            return (
              <div
                key={item.society.id}
                className={`rounded-2xl border overflow-hidden flex flex-col shadow-2xs transition-opacity ${
                  isHidden
                    ? 'border-dashed border-slate-300 bg-slate-100/70 opacity-75'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div
                  onClick={() => toggleCard(item.society.index, hasContributors)}
                  className="p-4 bg-[#dde6f2] cursor-pointer hover:bg-indigo-50/60 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="p-2 rounded-xl text-white shrink-0"
                        style={{ backgroundColor: item.society.color }}
                      >
                        <Landmark className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {editingSocIndex === item.society.index ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingSocValue}
                              onChange={(e) => setEditingSocValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const nextName = editingSocValue.trim();
                                  if (nextName) {
                                    onUpdateSocietyName?.(item.society.index, nextName);
                                  }
                                  setEditingSocIndex(null);
                                } else if (e.key === 'Escape') {
                                  setEditingSocIndex(null);
                                }
                              }}
                              className="w-full px-2 py-1 text-xs font-bold text-slate-900 bg-slate-50 border border-blue-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextName = editingSocValue.trim();
                                if (nextName) {
                                  onUpdateSocietyName?.(item.society.index, nextName);
                                }
                                setEditingSocIndex(null);
                              }}
                              className="p-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
                              title="सेव्ह करा"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSocIndex(null)}
                              className="p-1 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer shrink-0"
                              title="रद्द करा"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-bold text-slate-900 text-sm leading-snug truncate">
                              {item.society.name}
                            </h3>
                            {onUpdateSocietyName && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingSocIndex(item.society.index);
                                  setEditingSocValue(item.society.name);
                                }}
                                className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer shrink-0"
                                title="पतसंस्थेचे नाव बदला"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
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

                  {/* Per-Society Total PDF & Hide Action Bar */}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {isHidden
                        ? 'मुख्य स्क्रीनवर लपवलेली'
                        : hasContributors
                          ? `${item.memberCount} शिक्षकांची रक्कम नोंदवली आहे`
                          : 'अद्याप रक्कम नोंदवलेली नाही'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAdmin && onToggleHideSociety && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleHideSociety(item.society.index);
                          }}
                          title={
                            isHidden
                              ? 'मुख्य स्क्रीनवर पुन्हा दाखवा'
                              : 'मुख्य स्क्रीनवरून लपवा (Hide)'
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            isHidden
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                              : 'bg-slate-200/80 hover:bg-slate-300 text-slate-700'
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <Eye className="w-3 h-3" />
                              दाखवा
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              लपवा
                            </>
                          )}
                        </button>
                      )}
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
                            className="py-2 flex items-center justify-between gap-2 hover:bg-[#dde6f2] px-2 rounded-lg cursor-pointer transition-colors"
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

      {/* Already Entered Deductions Overview Table (Editable by Name & Cell) */}
      <div className="bg-[#dde6f2] rounded-2xl border border-indigo-200/80 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-indigo-200/80 bg-[#d4dfee] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
            <h3 className="font-bold text-slate-900 text-sm">
              आधीच नोंदवलेल्या रकमांचा तपशील ({enteredTeachers.length} शिक्षक)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="शिक्षकाचे नाव किंवा केंद्र शोधा..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg tabular-nums">
              एकूण नोंदवलेली रक्कम: {formatINR(grandEntered)}
            </span>
          </div>
        </div>

        <div className="tally-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-slate-100 border-b-2 border-slate-700">
                <th className="px-3 py-2.5 text-center font-bold border-r border-slate-700">अ नं</th>
                <th className="px-3 py-2.5 text-center font-bold border-r border-slate-700">केंद्र</th>
                <th className="px-3 py-2.5 text-center font-bold border-r border-slate-700 min-w-[180px]">शिक्षकाचे नाव</th>
                {visibleSocieties.map((soc) => (
                  <th
                    key={soc.id}
                    className="px-2.5 py-2.5 text-right font-semibold border-r border-slate-700 min-w-[110px]"
                    title={soc.name}
                  >
                    {soc.name}
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right font-bold border-r border-slate-700 bg-indigo-900/90 text-indigo-100">
                  एकूण नोंदवलेली
                </th>
                <th className="px-3 py-2.5 text-right font-bold border-r border-slate-700 bg-amber-900/80 text-amber-100">अपेक्षित कपात</th>
                <th className="px-2.5 py-2.5 text-center font-bold bg-slate-800">संपादन</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={6 + visibleSocieties.length} className="py-8 text-center text-slate-500">
                    अद्याप कोणत्याही शिक्षकाची पतसंस्था कपात रक्कम नोंदवलेली नाही.
                  </td>
                </tr>
              ) : (
                enteredTeachers.map((r) => {
                  const total = sumDeductions(r.deductions, r.customDeductions, hiddenSocieties);
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-indigo-50/40 transition-colors"
                    >
                      <td className="px-3 py-2 text-center text-slate-500 border-r border-slate-200 tabular-nums">
                        {r.serialNo || '—'}
                      </td>
                      <td className="px-3 py-2 text-center font-medium text-slate-700 border-r border-slate-200 whitespace-nowrap">
                        {r.kendra}
                      </td>
                      <td className="p-1 text-center border-r border-slate-200">
                        {onUpdateTeacherName ? (
                          <input
                            type="text"
                            value={r.teacherName}
                            onChange={(e) => onUpdateTeacherName(r.id, e.target.value)}
                            className="w-full text-center px-2 py-1 rounded-md font-bold text-indigo-800 bg-transparent hover:bg-[#dde6f2] focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                          />
                        ) : (
                          <span className="px-2 py-1 font-bold text-indigo-700 whitespace-nowrap block text-center">
                            {r.teacherName}
                          </span>
                        )}
                      </td>
                      {visibleSocieties.map((soc) => {
                        const val = r.deductions[soc.index] ?? 0;
                        return (
                          <td
                            key={soc.id}
                            className={`p-1 text-right tabular-nums border-r border-slate-200 ${
                              val > 0 ? 'bg-emerald-50/40' : ''
                            }`}
                          >
                            {onUpdateCell ? (
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={val === 0 ? '' : val}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  const num = rawVal === '' ? 0 : Math.max(0, Number(rawVal) || 0);
                                  onUpdateCell(r.id, soc.index, num);
                                }}
                                placeholder="0"
                                className={`w-full text-right px-2 py-1 rounded-md tabular-nums text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-[#dde6f2] ${
                                  val > 0
                                    ? 'font-bold text-slate-900 bg-transparent'
                                    : 'text-slate-400 bg-transparent hover:bg-slate-100/60'
                                }`}
                              />
                            ) : (
                              <span className={val > 0 ? 'font-bold text-slate-900' : 'text-slate-300'}>
                                {val > 0 ? formatNumberIN(val) : '—'}
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right font-extrabold text-emerald-700 border-r border-slate-200 tabular-nums">
                        {formatNumberIN(total)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900 border-r border-slate-200 tabular-nums">
                        {formatNumberIN(r.expectedTotal)}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => onEditRowModal(r)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                          title="पूर्ण तपशील संपादित करा"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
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

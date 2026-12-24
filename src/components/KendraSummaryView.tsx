import { ArrowRight, MapPin, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';
import type { PatsansthaRow, SocietyDef } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { cleanKendraName, formatINR, formatNumberIN, normalizeKendraKey } from '../utils/formatters';
import { exportKendraMatrixPdf } from '../utils/pdfExport';

export const DEFAULT_KENDRAS = [
  'SHIVARE MANGAON',
  'BAMBAVADE',
  'SHITTUR MALKAPUR',
  'SARUD',
  'SHITTUR WARUN',
  'PARALE NINAI',
  'SONURLE',
  'KARANJFEN',
  'SHAHUWADI',
  'MAAN',
  'PANUNDRE',
  'VIRALE',
  'YELVAN JUGAI',
  'WARUL',
  'PISHAVI',
  'UDGIRI',
  'BHEDASGAON',
  'MALKAPUR',
  'ANUSKURA',
  'AMBA',
  'MANJARE',
  'KADAVE',
  'SHIRALE MALKAPUR',
] as const;

interface KendraSummaryViewProps {
  rows: PatsansthaRow[];
  societyNames?: string[];
  extraSocieties?: SocietyDef[];
  hiddenSocieties?: boolean[];
  monthYearLabel?: string;
  onSelectKendra: (kendra: string) => void;
  onNotify?: (text: string) => void;
}

interface KendraStat {
  kendra: string;
  teacherCount: number;
  schoolCount: number;
  matchedCount: number;
  expectedTotal: number;
  enteredTotal: number;
  societyTotals: number[];
}

export function KendraSummaryView({ rows, societyNames, extraSocieties = [], hiddenSocieties, monthYearLabel = 'जून २०२५', onSelectKendra, onNotify }: KendraSummaryViewProps) {
  const effectiveSocieties = [
    ...SOCIETIES.map((s, idx) => ({
      ...s,
      shortName: societyNames?.[idx]?.trim() || s.shortName,
    })),
    ...extraSocieties,
  ];
  const visibleSocieties = effectiveSocieties.filter((s) => !hiddenSocieties?.[s.index]);
  const map = new Map<string, { schools: Set<string>; stat: KendraStat }>();

  const ensureKendra = (kendraName: string) => {
    const display = cleanKendraName(kendraName);
    const key = normalizeKendraKey(display);
    if (!key) return null;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        schools: new Set(),
        stat: {
          kendra: display,
          teacherCount: 0,
          schoolCount: 0,
          matchedCount: 0,
          expectedTotal: 0,
          enteredTotal: 0,
          societyTotals: new Array(effectiveSocieties.length).fill(0),
        },
      };
      map.set(key, entry);
    }
    return entry;
  };

  for (const k of DEFAULT_KENDRAS) {
    ensureKendra(k);
  }

  for (const row of rows) {
    if (row.kind === 'kendra_header' && row.kendra) {
      ensureKendra(row.kendra);
      continue;
    }
    if (row.kind !== 'teacher') continue;
    const entry = ensureKendra(row.kendra);
    if (!entry) continue;

    entry.schools.add(row.schoolOrKendra);
    entry.stat.teacherCount++;
    const rowSum = sumDeductions(row.deductions, row.customDeductions, hiddenSocieties);
    if (rowSum === row.expectedTotal) entry.stat.matchedCount++;
    entry.stat.expectedTotal += row.expectedTotal;
    entry.stat.enteredTotal += rowSum;
    row.deductions.forEach((v, idx) => {
      if (idx < effectiveSocieties.length) {
        entry.stat.societyTotals[idx] += v;
      }
    });
  }

  const kendraStats: KendraStat[] = Array.from(map.values()).map((e) => ({
    ...e.stat,
    schoolCount: e.schools.size,
  }));

  return (
    <div className="animate-fade-slide-up space-y-6">
      {/* Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2.5">
        {kendraStats.map((k) => {
          const pct = k.expectedTotal > 0 ? Math.min(100, (k.enteredTotal / k.expectedTotal) * 100) : 0;
          const isEmpty = k.teacherCount === 0;
          const isFullyMatched = !isEmpty && k.enteredTotal === k.expectedTotal && k.matchedCount === k.teacherCount;
          const diff = k.expectedTotal - k.enteredTotal;

          return (
            <div
              key={k.kendra}
              onClick={() => onSelectKendra(k.kendra)}
              className="group bg-[#dde6f2]/95 backdrop-blur-xs rounded-2xl border border-indigo-200/80 p-3 shadow-sm hover:shadow-xl hover:-translate-y-0.5 hover:border-indigo-400 transition-all duration-200 cursor-pointer flex flex-col justify-between min-w-0"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 group-hover:from-indigo-600 group-hover:to-violet-600 group-hover:text-white group-hover:shadow-md group-hover:shadow-indigo-500/20 transition-all shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-slate-900 text-xs leading-tight tracking-tight truncate" title={k.kendra}>
                        {k.kendra}
                      </h3>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {k.schoolCount} शाळा • {k.teacherCount} शिक्षक
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                      isEmpty
                        ? 'bg-slate-100 text-slate-500'
                        : isFullyMatched
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isEmpty ? (
                      'नोंद नाही'
                    ) : isFullyMatched ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> पूर्ण
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3" /> {k.matchedCount}/{k.teacherCount} जुळले
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-1.5 bg-slate-50 rounded-xl p-2 border border-slate-100">
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-500 font-medium truncate">अपेक्षित</p>
                    <p className="text-xs font-extrabold text-slate-900 tabular-nums truncate">
                      {formatINR(k.expectedTotal)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-500 font-medium truncate">नोंदवलेली</p>
                    <p className="text-xs font-extrabold text-emerald-700 tabular-nums truncate">
                      {formatINR(k.enteredTotal)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[10px] mb-1 gap-1">
                  <span className="text-slate-500 font-medium">{pct.toFixed(0)}%</span>
                  <span className="font-semibold text-rose-600 tabular-nums truncate">
                    {diff === 0 ? '₹0 बाकी' : `${formatINR(Math.abs(diff))}`}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-end text-[11px] font-semibold text-indigo-600 group-hover:text-indigo-700">
                  <span>शीटमध्ये पहा</span>
                  <ArrowRight className="w-3 h-3 ml-1 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Kendra Matrix Table */}
      <div className="bg-[#dde6f2] rounded-2xl border border-indigo-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-indigo-200/80 bg-[#d4dfee] flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-slate-900 text-sm">
            केंद्रनिहाय व पतसंस्थानिहाय एकत्रित तक्ता (Kendra-wise Matrix)
          </h3>
          <button
            type="button"
            onClick={() => {
              exportKendraMatrixPdf(kendraStats, visibleSocieties, monthYearLabel);
              onNotify?.('केंद्रनिहाय एकत्रित तक्ता PDF तयार झाली!');
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF डाउनलोड
          </button>
        </div>
        <div className="tally-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-slate-100 border-b-2 border-slate-700">
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700 whitespace-nowrap w-12">अ नं</th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700 whitespace-nowrap">केंद्र</th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700 whitespace-nowrap">शिक्षक</th>
                {visibleSocieties.map((s) => (
                  <th key={s.id} className="px-2.5 py-3 text-right font-semibold border-r border-slate-700 min-w-[105px] whitespace-nowrap">
                    {s.shortName}
                  </th>
                ))}
                <th className="px-3 py-3 text-right font-bold border-r border-slate-700 bg-indigo-900/90 text-indigo-100 whitespace-nowrap">
                  एकूण
                </th>
                <th className="px-3 py-3 text-right font-bold bg-amber-900/80 text-amber-100 whitespace-nowrap">अपेक्षित कपात</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {kendraStats.map((k, idx) => (
                <tr
                  key={k.kendra}
                  onClick={() => onSelectKendra(k.kendra)}
                  className="hover:bg-indigo-50/50 cursor-pointer transition-colors"
                >
                  <td className="px-3 py-2.5 text-center font-semibold text-slate-600 border-r border-slate-200 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2.5 text-center font-bold text-indigo-700 border-r border-slate-200 whitespace-nowrap">
                    {k.kendra}
                  </td>
                  <td className="px-3 py-2.5 text-center border-r border-slate-200 tabular-nums">
                    {k.teacherCount}
                  </td>
                  {visibleSocieties.map((s) => (
                    <td key={s.id} className="px-2.5 py-2.5 text-right tabular-nums border-r border-slate-200">
                      {formatNumberIN(k.societyTotals[s.index] ?? 0)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700 border-r border-slate-200 tabular-nums">
                    {formatNumberIN(k.enteredTotal)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                    {formatNumberIN(k.expectedTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

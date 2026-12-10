import { CheckCircle2, AlertCircle, Users, IndianRupee, Building2, TrendingUp } from 'lucide-react';
import { formatINR, formatNumberIN } from '../utils/formatters';

interface KpiCardsProps {
  totalTeachers: number;
  totalSchools: number;
  totalKendras: number;
  totalExpected: number;
  totalEntered: number;
  matchedCount: number;
  mismatchedCount: number;
  activeStatusFilter: 'all' | 'matched' | 'mismatched';
  onFilterStatus: (status: 'all' | 'matched' | 'mismatched') => void;
  monthLabel?: string;
}

export function KpiCards({
  totalTeachers,
  totalSchools,
  totalKendras,
  totalExpected,
  totalEntered,
  matchedCount,
  mismatchedCount,
  activeStatusFilter,
  onFilterStatus,
  monthLabel = 'जून २०२५',
}: KpiCardsProps) {
  const diff = totalExpected - totalEntered;
  const pct = totalExpected > 0 ? Math.min(100, (totalEntered / totalExpected) * 100) : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* Card 1: Teachers & Schools */}
      <div className="relative overflow-hidden bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 to-cyan-500" />
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              एकूण शिक्षक (Teachers)
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
              {formatNumberIN(totalTeachers)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-md shadow-blue-600/20">
            <Users className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-lg font-semibold">
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            {totalSchools} शाळा
          </span>
          <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg font-semibold">
            {totalKendras} केंद्रे
          </span>
        </div>
      </div>

      {/* Card 2: Expected Deduction */}
      <div className="relative overflow-hidden bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-amber-600" />
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              अपेक्षित संस्था कपात ({monthLabel})
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
              {formatINR(totalExpected)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-md shadow-amber-500/20">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          सर्व केंद्रांची एकूण अपेक्षित कपात रक्कम
        </p>
      </div>

      {/* Card 3: Entered Total */}
      <div className="relative overflow-hidden bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-600" />
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              नोंदवलेली एकूण कपात (एकूण)
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">
              {formatINR(totalEntered)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-500 font-medium">पूर्तता ({pct.toFixed(2)}%)</span>
            <span className={`font-bold tabular-nums ${diff === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {diff === 0 ? 'पूर्ण जुळले!' : `बाकी: ${formatINR(Math.abs(diff))}`}
            </span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card 4: Tally Status */}
      <div className="relative overflow-hidden bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-700 to-blue-700" />
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tally पडताळणी (True / False)
            </p>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-2xl font-extrabold text-emerald-600 tabular-nums">
                {matchedCount} <span className="text-xs font-semibold">True</span>
              </span>
              <span className="text-slate-300">/</span>
              <span className="text-2xl font-extrabold text-rose-600 tabular-nums">
                {mismatchedCount} <span className="text-xs font-semibold">False</span>
              </span>
            </div>
          </div>
          <div className={`p-2.5 rounded-xl ${mismatchedCount === 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
            {mismatchedCount === 0 ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onFilterStatus(activeStatusFilter === 'matched' ? 'all' : 'matched')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeStatusFilter === 'matched'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            जुळलेले ({matchedCount})
          </button>
          <button
            type="button"
            onClick={() => onFilterStatus(activeStatusFilter === 'mismatched' ? 'all' : 'mismatched')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeStatusFilter === 'mismatched'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            फरक असलेले ({mismatchedCount})
          </button>
        </div>
      </div>
    </div>
  );
}

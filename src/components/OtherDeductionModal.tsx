import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Wand2,
  RotateCcw,
  Save,
  Trash2,
  Hash,
  Building2,
  User,
} from 'lucide-react';
import {
  SOCIETIES,
  type CustomDeductionItem,
  type OtherDeductionRow,
} from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { formatINR } from '../utils/formatters';
import { CustomSocietiesSection } from './CustomSocietiesSection';

interface OtherDeductionModalProps {
  row: OtherDeductionRow | null;
  isNew?: boolean;
  defaultSerialNo?: string;
  expectedColumnTitle?: string;
  societyNames?: string[];
  onClose: () => void;
  onSave: (data: {
    serialNo: string;
    schoolName: string;
    teacherName: string;
    deductions: number[];
    customDeductions: CustomDeductionItem[];
    expectedTotal: number;
  }) => void;
  onDelete?: (rowId: string) => void;
  canFullEdit?: boolean;
  isAdmin?: boolean;
}

export function OtherDeductionModal({
  row,
  isNew = false,
  defaultSerialNo = '',
  expectedColumnTitle = 'संस्था कपात जून 2025 खालील प्रमाणे आहे',
  societyNames,
  onClose,
  onSave,
  onDelete,
  canFullEdit = true,
  isAdmin = true,
}: OtherDeductionModalProps) {
  const [serialNo, setSerialNo] = useState(row?.serialNo ?? defaultSerialNo);
  const [schoolName, setSchoolName] = useState(row?.schoolName ?? '');
  const [teacherName, setTeacherName] = useState(row?.teacherName ?? '');
  const [deductions, setDeductions] = useState<number[]>(
    row ? [...row.deductions] : new Array(SOCIETIES.length).fill(0)
  );
  const [customDeductions, setCustomDeductions] = useState<CustomDeductionItem[]>(
    row?.customDeductions ? [...row.customDeductions] : []
  );
  const [expectedTotal, setExpectedTotal] = useState<number>(
    row?.expectedTotal ?? 0
  );

  const currentTotal = sumDeductions(deductions, customDeductions);
  const remaining = expectedTotal - currentTotal;
  const isMatch = currentTotal === expectedTotal;

  const handleFillRemaining = (idx: number) => {
    if (remaining <= 0) return;
    setDeductions((prev) => {
      const next = [...prev];
      next[idx] = Math.max(0, (next[idx] ?? 0) + remaining);
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherName.trim() || !schoolName.trim()) return;
    onSave({
      serialNo: serialNo.trim(),
      schoolName: schoolName.trim(),
      teacherName: teacherName.trim(),
      deductions,
      customDeductions: customDeductions.filter((c) => c.name.trim() !== ''),
      expectedTotal,
    });
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4">
      <div className="animate-fade-slide-up bg-[#dde6f2] rounded-3xl shadow-2xl ring-1 ring-slate-900/10 border border-slate-200/80 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="relative overflow-hidden px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 text-white flex items-start justify-between gap-4">
          <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-cyan-500/15 blur-2xl" />
          <div className="relative">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              {isNew
                ? 'इतर कपात • नवीन नोंद'
                : `इतर कपात • अ नं: ${row?.serialNo || '—'}`}
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold mt-0.5 tracking-tight">
              {isNew ? 'नवीन इतर कपात तपशील' : row?.teacherName || 'इतर कपात तपशील'}
            </h2>
            {!isNew && row?.schoolName && (
              <p className="text-xs text-slate-300 mt-0.5">{row.schoolName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="relative p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-[#dde6f2]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto tally-scroll p-6 space-y-5"
        >
          {/* Basic Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 p-4 rounded-2xl bg-slate-50/90 border border-slate-200/90">
            <div className="sm:col-span-2">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1.5">
                <Hash className="w-3.5 h-3.5 text-slate-400" />
                अ नं
              </label>
              <input
                type="text"
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                placeholder="1"
                className="w-full px-3 py-2 text-sm font-semibold text-center bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 tabular-nums"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                शाळेचे नाव *
              </label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="शाळेचे नाव भरा"
                className="w-full px-3 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                शिक्षकाचे नाव *
              </label>
              <input
                type="text"
                required
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="शिक्षकाचे पूर्ण नाव"
                className="w-full px-3 py-2 text-sm font-semibold bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Live Tally Banner */}
          <div
            className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-4 ${
              isMatch
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center gap-6 flex-wrap">
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  {expectedColumnTitle}
                </p>
                {!isAdmin ? (
                  <p
                    className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums select-none"
                    title="ही रक्कम फक्त अ‍ॅडमिन बदलू शकतो"
                  >
                    {formatINR(expectedTotal)}
                  </p>
                ) : (
                  <input
                    type="number"
                    min={0}
                    value={expectedTotal === 0 ? '' : expectedTotal}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) =>
                      setExpectedTotal(
                        e.target.value === ''
                          ? 0
                          : Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    placeholder="0"
                    className="mt-0.5 w-32 px-2.5 py-1 text-lg font-extrabold text-slate-900 bg-[#dde6f2] border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  नोंदवलेली एकूण (एकूण)
                </p>
                <p className="text-xl font-extrabold text-indigo-700 tabular-nums mt-1">
                  {formatINR(currentTotal)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  फरक / शिल्लक
                </p>
                <p
                  className={`text-xl font-extrabold tabular-nums mt-1 ${
                    isMatch ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {isMatch ? '₹0' : formatINR(remaining)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
                  isMatch ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {isMatch ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Tally True (जुळले)
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4" /> Tally False (अपूर्ण)
                  </>
                )}
              </span>
            </div>
          </div>

          {/* 9 Society Inputs Grid */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-800">
                पतसंस्था निहाय कपात रक्कम (९ संस्था)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDeductions(new Array(SOCIETIES.length).fill(0));
                  setCustomDeductions([]);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> सर्व ० करा
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {SOCIETIES.map((soc, idx) => {
                const socName = societyNames?.[idx]?.trim() || soc.name;
                return (
                <div
                  key={soc.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-indigo-300 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: soc.color }}
                      />
                      <label
                        className="text-xs font-semibold text-slate-700 truncate"
                        title={socName}
                      >
                        {socName}
                      </label>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={deductions[idx] === 0 ? '' : deductions[idx]}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => {
                        const val =
                          e.target.value === ''
                            ? 0
                            : Math.max(0, Number(e.target.value) || 0);
                        setDeductions((prev) => {
                          const next = [...prev];
                          next[idx] = val;
                          return next;
                        });
                      }}
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 text-sm font-bold text-slate-900 bg-[#dde6f2] border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => handleFillRemaining(idx)}
                        title={`बाकी ${formatINR(remaining)} या संस्थेत भरा`}
                        className="px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" /> बाकी
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          {/* Custom Societies (beyond the 9 fixed ones) */}
          <CustomSocietiesSection
            items={customDeductions}
            remaining={remaining}
            onChange={setCustomDeductions}
          />

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            {!isNew && row && onDelete && canFullEdit ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(row.id);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                नोंद हटवा
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                रद्द करा
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md shadow-blue-600/20 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                जतन करा
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

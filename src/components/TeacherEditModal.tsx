import { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Wand2, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { CustomDeductionItem, PatsansthaRow, SocietyDef } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { formatINR } from '../utils/formatters';
import { CustomSocietiesSection } from './CustomSocietiesSection';

interface TeacherEditModalProps {
  row: PatsansthaRow | null;
  isNew?: boolean;
  kendras: string[];
  monthLabel?: string;
  onClose: () => void;
  onSaveExisting: (
    rowId: string,
    deductions: number[],
    expectedTotal: number,
    customDeductions: CustomDeductionItem[]
  ) => void;
  onAddNew: (data: {
    serialNo: string;
    schoolOrKendra: string;
    teacherName: string;
    kendra: string;
    deductions: number[];
    customDeductions: CustomDeductionItem[];
    expectedTotal: number;
  }) => void;
  onDelete?: (row: PatsansthaRow) => void;
  canFullEdit?: boolean;
  isAdmin?: boolean;
  societyNames?: string[];
  extraSocieties?: SocietyDef[];
  hiddenSocieties?: boolean[];
}

export function TeacherEditModal({
  row,
  isNew = false,
  kendras,
  monthLabel = 'जून २०२५',
  onClose,
  onSaveExisting,
  onAddNew,
  onDelete,
  canFullEdit = true,
  isAdmin = true,
  societyNames,
  extraSocieties = [],
  hiddenSocieties,
}: TeacherEditModalProps) {
  const effectiveSocieties = [
    ...SOCIETIES.map((soc, idx) => ({
      ...soc,
      name: societyNames?.[idx]?.trim() || soc.name,
    })),
    ...extraSocieties,
  ];
  const [serialNo, setSerialNo] = useState(row?.serialNo ?? '');
  const [schoolName, setSchoolName] = useState(row?.schoolOrKendra ?? '');
  const [teacherName, setTeacherName] = useState(row?.teacherName ?? '');
  const [kendra, setKendra] = useState(row?.kendra || kendras[0] || 'SHIVARE MANGAON');
  const [deductions, setDeductions] = useState<number[]>(() => {
    const base = row ? [...row.deductions] : [];
    while (base.length < effectiveSocieties.length) base.push(0);
    return base;
  });
  const [customDeductions, setCustomDeductions] = useState<CustomDeductionItem[]>(
    row?.customDeductions ? [...row.customDeductions] : []
  );
  const [expectedTotal, setExpectedTotal] = useState<number>(row?.expectedTotal ?? 0);

  const currentTotal = sumDeductions(deductions, customDeductions, hiddenSocieties);
  const remaining = expectedTotal - currentTotal;
  const isMatch = currentTotal === expectedTotal;

  const handleFillRemaining = (idx: number) => {
    if (remaining <= 0) return;
    setDeductions((prev) => {
      const next = [...prev];
      next[idx] = Math.max(0, next[idx] + remaining);
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCustom = customDeductions.filter((c) => c.name.trim() !== '');
    if (isNew) {
      if (!teacherName.trim() || !schoolName.trim()) return;
      onAddNew({
        serialNo: serialNo.trim(),
        schoolOrKendra: schoolName.trim().toUpperCase(),
        teacherName: teacherName.trim().toUpperCase(),
        kendra,
        deductions,
        customDeductions: cleanedCustom,
        expectedTotal,
      });
    } else if (row) {
      onSaveExisting(row.id, deductions, expectedTotal, cleanedCustom);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="animate-fade-slide-up bg-[#dde6f2] rounded-3xl shadow-2xl ring-1 ring-slate-900/5 border border-slate-200/80 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              {isNew ? 'नवीन शिक्षक नोंदवा' : `केंद्र: ${row?.kendra} • अ नं: ${row?.serialNo || '—'}`}
            </p>
            <h2 className="text-lg font-bold mt-0.5">
              {isNew ? 'नवीन शिक्षक कपात तपशील' : row?.teacherName}
            </h2>
            {!isNew && (
              <p className="text-xs text-slate-300 mt-0.5">{row?.schoolOrKendra}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-[#dde6f2]/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto tally-scroll p-6 space-y-5">
          {/* New Teacher Basic Fields */}
          {isNew && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  केंद्र (Kendra)
                </label>
                <select
                  value={kendra}
                  onChange={(e) => setKendra(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {kendras.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  अ नं (Serial No)
                </label>
                <input
                  type="text"
                  value={serialNo}
                  onChange={(e) => setSerialNo(e.target.value)}
                  placeholder="उदा. 631"
                  className="w-full px-3 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  शाळेचे नाव (School Name) *
                </label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="VIDYAMANDIR ..."
                  className="w-full px-3 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  शिक्षकाचे नाव (Teacher Name) *
                </label>
                <input
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="शिक्षकाचे पूर्ण नाव"
                  className="w-full px-3 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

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
                  अपेक्षित कपात ({monthLabel})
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
                      setExpectedTotal(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0))
                    }
                    className="mt-0.5 w-32 px-2.5 py-1 text-lg font-extrabold text-slate-900 bg-[#dde6f2] border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">नोंदवलेली एकूण (एकूण)</p>
                <p className="text-xl font-extrabold text-indigo-700 tabular-nums mt-1">
                  {formatINR(currentTotal)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">फरक / शिल्लक</p>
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
              {effectiveSocieties.map((soc) => {
                const socName = soc.name;
                const idx = soc.index;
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
                      <label className="text-xs font-semibold text-slate-700 truncate" title={socName}>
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
                        const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0);
                        setDeductions((prev) => {
                          const next = [...prev];
                          next[idx] = val;
                          return next;
                        });
                      }}
                      className="w-full px-3 py-1.5 text-right text-sm font-bold bg-[#dde6f2] border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => handleFillRemaining(idx)}
                        title={`शिल्लक ${formatINR(remaining)} येथे भरा`}
                        className="shrink-0 px-2 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" /> +{remaining}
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

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
            <div>
              {!isNew && row && onDelete && canFullEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(row);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete करा
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                रद्द करा
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {isNew ? 'शिक्षक जोडा' : 'बदल जतन करा'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

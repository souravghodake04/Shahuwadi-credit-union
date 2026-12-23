import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Pencil, Trash2, Sparkles, Search, Filter, X, Plus } from 'lucide-react';
import type { PatsansthaRow, SocietyDef } from '../types/patsanstha';
import { SOCIETIES } from '../types/patsanstha';
import { sumDeductions } from '../utils/csvParser';
import { formatNumberIN, formatINR } from '../utils/formatters';

interface TallySheetTableProps {
  rows: PatsansthaRow[];
  expectedColumnTitle: string;
  monthLabel?: string;
  kendras: string[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedKendra: string;
  onKendraChange: (k: string) => void;
  statusFilter: 'all' | 'matched' | 'mismatched';
  onStatusFilterChange: (s: 'all' | 'matched' | 'mismatched') => void;
  onUpdateCell: (rowId: string, societyIndex: number, value: number) => void;
  onUpdateRowFields?: (
    rowId: string,
    patch: Partial<
      Pick<PatsansthaRow, 'serialNo' | 'schoolOrKendra' | 'teacherName' | 'expectedTotal'>
    >
  ) => void;
  onEditRowModal: (row: PatsansthaRow) => void;
  onDeleteRow: (row: PatsansthaRow) => void;
  onAddKendra?: (name: string) => void;
  onAddRowInKendra?: (kendraName: string) => void;
  canFullEdit?: boolean;
  isAdmin?: boolean;
  societyNames?: string[];
  extraSocieties?: SocietyDef[];
  hiddenSocieties?: boolean[];
}

interface ComputedBreakTotals {
  societyTotals: number[];
  sumTotal: number;
  expectedTotal: number;
  isMatch: boolean;
}

export function TallySheetTable({
  rows,
  expectedColumnTitle,
  monthLabel = 'जून २०२५',
  kendras,
  searchQuery,
  onSearchChange,
  selectedKendra,
  onKendraChange,
  statusFilter,
  onStatusFilterChange,
  onUpdateCell,
  onUpdateRowFields,
  onEditRowModal,
  onDeleteRow,
  onAddKendra,
  onAddRowInKendra,
  canFullEdit = true,
  isAdmin = true,
  societyNames,
  extraSocieties = [],
  hiddenSocieties,
}: TallySheetTableProps) {
  const effectiveSocieties = useMemo(
    () => [
      ...SOCIETIES.map((soc, idx) => {
        const custom = societyNames?.[idx]?.trim();
        return {
          ...soc,
          name: custom || soc.name,
          shortName: custom || soc.shortName,
        };
      }),
      ...extraSocieties,
    ],
    [societyNames, extraSocieties]
  );
  const totalSocietyCount = effectiveSocieties.length;
  const visibleSocieties = useMemo(
    () => effectiveSocieties.filter((soc) => !hiddenSocieties?.[soc.index]),
    [effectiveSocieties, hiddenSocieties]
  );
  const [compactHeaders, setCompactHeaders] = useState(true);
  const [editingTextCell, setEditingTextCell] = useState<{
    rowId: string;
    field: 'schoolOrKendra' | 'teacherName';
  } | null>(null);
  const [isAddingKendra, setIsAddingKendra] = useState(false);
  const [newKendraName, setNewKendraName] = useState('');

  const handleConfirmAddKendra = () => {
    const trimmed = newKendraName.trim();
    if (!trimmed) return;
    onAddKendra?.(trimmed);
    setNewKendraName('');
    setIsAddingKendra(false);
  };

  const isFiltered =
    searchQuery.trim().length > 0 || selectedKendra !== 'ALL' || statusFilter !== 'all';

  // Pre-compute live block subtotals for every kendra_break / total / subtotal row in the full dataset
  const computedSubtotals = useMemo(() => {
    const map = new Map<string, ComputedBreakTotals>();
    let blockSociety = new Array(totalSocietyCount).fill(0);
    let blockCustom = 0;
    let blockExpected = 0;

    const grandSociety = new Array(totalSocietyCount).fill(0);
    let grandCustom = 0;
    let grandExpected = 0;

    for (const row of rows) {
      if (row.kind === 'kendra_header') {
        blockSociety = new Array(totalSocietyCount).fill(0);
        blockCustom = 0;
        blockExpected = 0;
      } else if (row.kind === 'teacher') {
        row.deductions.forEach((v, i) => {
          if (i < totalSocietyCount) {
            blockSociety[i] += v;
            grandSociety[i] += v;
          }
        });
        const customSum = (row.customDeductions ?? []).reduce(
          (acc, c) => acc + (Number(c.amount) || 0),
          0
        );
        blockCustom += customSum;
        grandCustom += customSum;
        blockExpected += row.expectedTotal;
        grandExpected += row.expectedTotal;
      } else if (row.kind === 'kendra_break' || row.kind === 'total') {
        const sumTotal = sumDeductions(blockSociety, undefined, hiddenSocieties) + blockCustom;
        map.set(row.id, {
          societyTotals: [...blockSociety],
          sumTotal,
          expectedTotal: blockExpected,
          isMatch: sumTotal === blockExpected,
        });
        blockSociety = new Array(totalSocietyCount).fill(0);
        blockCustom = 0;
        blockExpected = 0;
      } else if (row.kind === 'subtotal') {
        const sumTotal = sumDeductions(grandSociety, undefined, hiddenSocieties) + grandCustom;
        map.set(row.id, {
          societyTotals: [...grandSociety],
          sumTotal,
          expectedTotal: grandExpected,
          isMatch: sumTotal === grandExpected,
        });
      }
    }
    return map;
  }, [rows, totalSocietyCount, hiddenSocieties]);

  // Determine visible rows based on filters
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return rows.filter((row) => {
      if (!isFiltered) return true;

      // When filtering, show matching teacher rows (and kendra headers if only kendra filter is active without search/status)
      if (row.kind !== 'teacher') {
        if (
          selectedKendra !== 'ALL' &&
          !q &&
          statusFilter === 'all' &&
          ((row.kind === 'kendra_header' && row.kendra === selectedKendra) ||
            (row.kind === 'kendra_break' && row.kendra === selectedKendra))
        ) {
          return true;
        }
        return false;
      }

      if (selectedKendra !== 'ALL' && row.kendra !== selectedKendra) {
        return false;
      }

      const rowSum = sumDeductions(row.deductions, row.customDeductions, hiddenSocieties);
      const matched = rowSum === row.expectedTotal;

      if (statusFilter === 'matched' && !matched) return false;
      if (statusFilter === 'mismatched' && matched) return false;

      if (q) {
        const hay = `${row.serialNo} ${row.schoolOrKendra} ${row.teacherName} ${row.kendra}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [rows, isFiltered, searchQuery, selectedKendra, statusFilter, hiddenSocieties]);

  // Visible teachers footer summary
  const visibleSummary = useMemo(() => {
    const societyTotals = new Array(totalSocietyCount).fill(0);
    let customTotal = 0;
    let expectedTotal = 0;
    let teacherCount = 0;

    for (const row of visibleRows) {
      if (row.kind === 'teacher') {
        teacherCount++;
        row.deductions.forEach((v, i) => {
          if (i < totalSocietyCount) {
            societyTotals[i] += v;
          }
        });
        customTotal += (row.customDeductions ?? []).reduce(
          (acc, c) => acc + (Number(c.amount) || 0),
          0
        );
        expectedTotal += row.expectedTotal;
      }
    }

    const sumTotal = sumDeductions(societyTotals, undefined, hiddenSocieties) + customTotal;
    return {
      teacherCount,
      societyTotals,
      sumTotal,
      expectedTotal,
      isMatch: sumTotal === expectedTotal,
    };
  }, [visibleRows, totalSocietyCount, hiddenSocieties]);

  return (
    <div className="animate-fade-slide-up bg-[#dde6f2]/95 backdrop-blur-xs rounded-3xl border border-indigo-200/80 shadow-md shadow-slate-900/5 overflow-hidden flex flex-col">
      {/* Filter & Search Toolbar */}
      <div className="p-4 border-b border-indigo-200/80 bg-gradient-to-r from-[#d4dfee] via-[#dde6f2] to-indigo-50/70 flex flex-col lg:flex-row lg:items-center gap-3 justify-between no-print">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 w-full sm:min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="शिक्षकाचे नाव, शाळा किंवा अ नं शोधा..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Kendra Dropdown */}
          <div className="relative w-full sm:w-auto sm:min-w-[200px]">
            {isAddingKendra ? (
              <div className="flex items-center gap-1.5 bg-[#dde6f2] border border-indigo-400 rounded-xl p-1 shadow-xs">
                <input
                  type="text"
                  autoFocus
                  value={newKendraName}
                  onChange={(e) => setNewKendraName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleConfirmAddKendra();
                    } else if (e.key === 'Escape') {
                      setIsAddingKendra(false);
                      setNewKendraName('');
                    }
                  }}
                  placeholder="नवीन केंद्राचे नाव..."
                  className="px-2.5 py-1 text-xs font-medium text-slate-800 focus:outline-none w-40"
                />
                <button
                  type="button"
                  onClick={handleConfirmAddKendra}
                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  जोडा
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingKendra(false);
                    setNewKendraName('');
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="रद्द करा"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedKendra}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_KENDRA__') {
                      setIsAddingKendra(true);
                      return;
                    }
                    onKendraChange(e.target.value);
                  }}
                  className="w-full pl-9 pr-7 py-2 text-sm bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 font-medium text-slate-700 cursor-pointer"
                >
                  <option value="ALL">सर्व केंद्रे ({kendras.length})</option>
                  {kendras.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                  {canFullEdit && onAddKendra && (
                    <option value="__ADD_KENDRA__">+ नवीन केंद्र जोडा (Add Kendra)</option>
                  )}
                </select>
              </>
            )}
          </div>

          {/* Status Segmented Filter */}
          <div className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1 gap-0.5 max-w-full">
            {(
              [
                { key: 'all', label: 'सर्व' },
                { key: 'matched', label: 'True (जुळलेले)' },
                { key: 'mismatched', label: 'False (फरक)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onStatusFilterChange(opt.key)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  statusFilter === opt.key
                    ? 'bg-[#dde6f2] text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onKendraChange('ALL');
                onStatusFilterChange('all');
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer"
            >
              फिल्टर काढा
            </button>
          )}
          <button
            type="button"
            onClick={() => setCompactHeaders((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-[#dde6f2] border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
          >
            {compactHeaders ? 'पूर्ण नावे दाखवा' : 'संक्षिप्त शीर्षक'}
          </button>
          <span className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-semibold tabular-nums">
            {visibleSummary.teacherCount} शिक्षक
          </span>
        </div>
      </div>

      {/* Interactive Spreadsheet Container */}
      <div className="tally-scroll overflow-auto max-h-[68vh] print-full relative">
        <table className="w-full border-collapse text-[11px] sm:text-xs">
          <thead className="sticky top-0 z-30">
            <tr className="bg-slate-800 text-slate-100 border-b-2 border-slate-700">
              <th className="lg:sticky lg:left-0 lg:z-40 bg-slate-800 px-1 py-2.5 text-center font-bold border-b-2 border-r border-slate-700 w-[40px] min-w-[40px]">
                अ नं
              </th>
              <th className="lg:sticky lg:left-[40px] lg:z-40 bg-slate-800 px-1.5 py-2.5 text-center font-bold border-b-2 border-r border-slate-700 min-w-[155px]">
                शाळेचे नाव
              </th>
              <th className="lg:sticky lg:left-[195px] lg:z-40 bg-slate-800 px-1.5 py-2.5 text-center font-bold border-b-2 border-r-2 border-slate-700 min-w-[165px] lg:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.2)]">
                शिक्षकाचे नाव
              </th>
              {visibleSocieties.map((soc) => (
                <th
                  key={soc.id}
                  className="px-1.5 py-2 text-center font-semibold border-b-2 border-r border-slate-700 min-w-[66px] leading-tight text-[11px]"
                  title={soc.name}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: soc.color }}
                    />
                    <span>{compactHeaders ? soc.shortName : soc.name}</span>
                  </div>
                </th>
              ))}
              <th className="px-1.5 py-2.5 text-center font-bold border-b-2 border-r border-slate-700 bg-indigo-900/90 text-indigo-100 min-w-[68px]">
                एकूण
              </th>
              <th className="px-1 py-2.5 text-center font-bold border-b-2 border-r border-slate-700 bg-slate-800 min-w-[60px]">
                Tally
              </th>
              <th className="px-1.5 py-2.5 text-center font-bold border-b-2 border-r border-slate-700 bg-amber-900/80 text-amber-100 min-w-[76px] leading-tight text-[11px]">
                {compactHeaders ? `अपेक्षित (${monthLabel})` : expectedColumnTitle}
              </th>
              <th className="px-1.5 py-2.5 text-center font-bold border-b-2 border-slate-700 bg-slate-800 min-w-[74px] no-print">
                फरक / कृती
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={7 + visibleSocieties.length} className="py-16 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <Sparkles className="w-8 h-8 text-slate-300" />
                    <p className="text-sm font-semibold text-slate-700">
                      निवडलेल्या फिल्टरनुसार कोणतीही नोंद सापडली नाही.
                    </p>
                    <p className="text-xs text-slate-500">
                      शोध किंवा केंद्र फिल्टर बदलून पुन्हा पहा.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                if (row.kind === 'kendra_header') {
                  return (
                    <tr key={row.id} className="bg-indigo-50 border-y border-indigo-200/80">
                      <td className="lg:sticky lg:left-0 lg:z-10 bg-indigo-50 px-3 py-2 font-bold text-indigo-900 border-r border-indigo-200/80">
                        {row.serialNo}
                      </td>
                      <td
                        colSpan={2}
                        className="lg:sticky lg:left-[60px] lg:z-10 bg-indigo-50 px-3 py-2 font-extrabold text-indigo-900 tracking-wide border-r-2 border-indigo-200/80 lg:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]"
                      >
                        केंद्र: {row.schoolOrKendra}
                      </td>
                      <td colSpan={4 + visibleSocieties.length} className="px-3 py-2 text-xs text-indigo-700 font-medium">
                        <div className="flex items-center justify-between gap-2">
                          <span>{row.schoolOrKendra} केंद्रातील शाळा व शिक्षकांची यादी</span>
                          {onAddRowInKendra && (
                            <button
                              type="button"
                              onClick={() => onAddRowInKendra(row.kendra || row.schoolOrKendra)}
                              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-2xs cursor-pointer no-print"
                            >
                              <Plus className="w-3 h-3" />
                              या केंद्रात शिक्षक जोडा
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (row.kind === 'kendra_break' || row.kind === 'total' || row.kind === 'subtotal') {
                  const totals = computedSubtotals.get(row.id) ?? {
                    societyTotals: row.deductions,
                    sumTotal: sumDeductions(row.deductions, undefined, hiddenSocieties),
                    expectedTotal: row.expectedTotal,
                    isMatch: false,
                  };
                  const isGrand = row.kind === 'subtotal';
                  const isFinalBlock = row.kind === 'total';

                  const bgClass = isGrand
                    ? 'bg-slate-200 text-slate-900 font-extrabold border-y-2 border-slate-300'
                    : isFinalBlock
                      ? 'bg-amber-100/90 text-slate-900 font-bold'
                      : 'bg-amber-50/90 text-slate-900 font-bold border-y-2 border-amber-200';

                  const stickyBg = isGrand
                    ? 'bg-slate-200 text-slate-900'
                    : isFinalBlock
                      ? 'bg-amber-100 text-slate-900'
                      : 'bg-amber-50 text-slate-900';

                  return (
                    <tr key={row.id} className={bgClass}>
                      <td className={`lg:sticky lg:left-0 lg:z-10 ${stickyBg} px-1 py-2 text-center border-r border-slate-300/40 tabular-nums`}>
                        {row.serialNo}
                      </td>
                      <td className={`lg:sticky lg:left-[40px] lg:z-10 ${stickyBg} px-1.5 py-2 text-center border-r border-slate-300/40 whitespace-normal break-words`}>
                        {row.kind === 'kendra_break' ? null : (
                          <span>{row.schoolOrKendra}</span>
                        )}
                      </td>
                      <td
                        className={`lg:sticky lg:left-[195px] lg:z-10 ${stickyBg} px-1.5 py-2 text-center border-r-2 border-slate-300/60 lg:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.15)] whitespace-normal break-words`}
                      >
                        {row.kind === 'kendra_break'
                          ? `${row.kendra} एकूण`
                          : row.teacherName}
                      </td>
                      {visibleSocieties.map((soc) => (
                        <td
                          key={soc.id}
                          className="px-1.5 py-2 text-center tabular-nums border-r border-slate-300/30"
                        >
                          {formatNumberIN(totals.societyTotals[soc.index] ?? 0)}
                        </td>
                      ))}
                      <td className="px-1.5 py-2 text-center tabular-nums border-r border-slate-300/40">
                        {formatNumberIN(totals.sumTotal)}
                      </td>
                      <td className="px-1 py-2 text-center border-r border-slate-300/40">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            totals.isMatch
                              ? 'bg-emerald-500/20 text-emerald-700'
                              : isGrand
                                ? 'bg-rose-500/30 text-rose-200'
                                : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {totals.isMatch ? 'True' : 'False'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums border-r border-slate-300/40">
                        {formatNumberIN(totals.expectedTotal)}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums no-print">
                        {totals.isMatch ? (
                          <span className="text-emerald-600 text-xs font-bold">जुळले</span>
                        ) : (
                          <span className={isGrand ? 'text-amber-300' : 'text-rose-700'}>
                            {formatINR(totals.expectedTotal - totals.sumTotal)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                }

                // Teacher Row
                const rowSum = sumDeductions(row.deductions, row.customDeductions, hiddenSocieties);
                const isMatch = rowSum === row.expectedTotal;
                const diff = row.expectedTotal - rowSum;

                const teacherStickyBg = isMatch
                  ? 'bg-emerald-50 group-hover:bg-emerald-100'
                  : 'bg-[#dde6f2] group-hover:bg-slate-50';

                return (
                  <tr
                    key={row.id}
                    className={`group transition-colors ${
                      isMatch
                        ? 'bg-emerald-50 hover:bg-emerald-100'
                        : 'bg-[#dde6f2] hover:bg-slate-50'
                    }`}
                  >
                    <td className={`lg:sticky lg:left-0 lg:z-10 ${teacherStickyBg} transition-colors p-0.5 text-center font-medium text-slate-600 border-r border-slate-200 tabular-nums`}>
                      <input
                        type="text"
                        value={row.serialNo}
                        onChange={(e) =>
                          onUpdateRowFields?.(row.id, { serialNo: e.target.value })
                        }
                        placeholder="अ नं"
                        className="w-full text-center px-0.5 py-1 rounded-md bg-transparent hover:bg-slate-100/70 focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-indigo-500 text-[11px] tabular-nums"
                      />
                    </td>
                    <td
                      className={`lg:sticky lg:left-[40px] lg:z-10 ${teacherStickyBg} transition-colors p-0.5 text-center text-slate-700 border-r border-slate-200 min-w-[155px]`}
                      title={row.schoolOrKendra}
                    >
                      {editingTextCell?.rowId === row.id && editingTextCell.field === 'schoolOrKendra' ? (
                        <input
                          type="text"
                          autoFocus
                          value={row.schoolOrKendra}
                          onChange={(e) =>
                            onUpdateRowFields?.(row.id, { schoolOrKendra: e.target.value })
                          }
                          onBlur={() => setEditingTextCell(null)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              setEditingTextCell(null);
                            }
                          }}
                          placeholder="शाळेचे नाव..."
                          className="w-full text-center px-1.5 py-1 rounded-md bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs text-slate-800"
                        />
                      ) : (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setEditingTextCell({ rowId: row.id, field: 'schoolOrKendra' })
                          }
                          onFocus={() =>
                            setEditingTextCell({ rowId: row.id, field: 'schoolOrKendra' })
                          }
                          className="w-full px-1.5 py-1 rounded-md hover:bg-slate-100/70 text-[11px] sm:text-xs text-slate-800 text-center whitespace-normal break-words leading-snug cursor-text min-h-[26px] flex items-center justify-center"
                        >
                          {row.schoolOrKendra || (
                            <span className="text-slate-400">शाळेचे नाव...</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td
                      className={`lg:sticky lg:left-[195px] lg:z-10 ${teacherStickyBg} transition-colors p-0.5 text-center font-semibold text-slate-900 border-r-2 border-slate-200 min-w-[165px] lg:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]`}
                      title={row.teacherName}
                    >
                      {editingTextCell?.rowId === row.id && editingTextCell.field === 'teacherName' ? (
                        <input
                          type="text"
                          autoFocus
                          value={row.teacherName}
                          onChange={(e) =>
                            onUpdateRowFields?.(row.id, { teacherName: e.target.value })
                          }
                          onBlur={() => setEditingTextCell(null)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              setEditingTextCell(null);
                            }
                          }}
                          placeholder="शिक्षकाचे नाव..."
                          className="w-full text-center px-1.5 py-1 rounded-md bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-semibold text-slate-900"
                        />
                      ) : (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setEditingTextCell({ rowId: row.id, field: 'teacherName' })
                          }
                          onFocus={() =>
                            setEditingTextCell({ rowId: row.id, field: 'teacherName' })
                          }
                          className="w-full px-1.5 py-1 rounded-md hover:bg-slate-100/70 text-[11px] sm:text-xs font-semibold text-slate-900 text-center whitespace-normal break-words leading-snug cursor-text min-h-[26px] flex items-center justify-center"
                        >
                          {row.teacherName || (
                            <span className="text-slate-400 font-normal">शिक्षकाचे नाव...</span>
                          )}
                        </div>
                      )}
                    </td>

                    {visibleSocieties.map((soc) => {
                      const val = row.deductions?.[soc.index] ?? 0;
                      return (
                      <td
                        key={soc.id}
                        className="p-0.5 border-r border-slate-200/80 text-center"
                      >
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={val === 0 ? '' : val}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            const rawVal = e.target.value;
                            const num = rawVal === '' ? 0 : Math.max(0, Number(rawVal) || 0);
                            onUpdateCell(row.id, soc.index, num);
                          }}
                          className={`w-full text-center px-1 py-1 rounded-md tabular-nums text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-[#dde6f2] ${
                            val > 0
                              ? 'font-semibold text-slate-900 bg-indigo-50/40'
                              : 'text-slate-400 bg-transparent hover:bg-slate-100/70'
                          }`}
                        />
                      </td>
                      );
                    })}

                    <td className="px-1.5 py-1.5 text-center font-bold text-slate-900 bg-indigo-50/30 border-r border-slate-200 tabular-nums">
                      {formatNumberIN(rowSum)}
                    </td>

                    <td className="px-1 py-1.5 text-center border-r border-slate-200">
                      {isMatch ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          True
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                          <XCircle className="w-3 h-3" />
                          False
                        </span>
                      )}
                    </td>

                    <td
                      className="px-1.5 py-1.5 text-center font-bold text-amber-900 bg-amber-50/40 border-r border-slate-200 tabular-nums"
                      title={!isAdmin ? 'ही रक्कम फक्त अ‍ॅडमिन बदलू शकतो' : undefined}
                    >
                      {!isAdmin ? (
                        <span className="select-none">{formatNumberIN(row.expectedTotal)}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={row.expectedTotal === 0 ? '' : row.expectedTotal}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            const rawVal = e.target.value;
                            const num =
                              rawVal === '' ? 0 : Math.max(0, Number(rawVal) || 0);
                            onUpdateRowFields?.(row.id, { expectedTotal: num });
                          }}
                          placeholder="0"
                          className="w-full text-center px-1 py-1 rounded-md tabular-nums text-xs font-bold text-amber-900 bg-transparent hover:bg-amber-100/50 focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      )}
                    </td>

                    <td className="px-1.5 py-1.5 text-center tabular-nums no-print">
                      <div className="flex items-center justify-center gap-1.5">
                        {diff === 0 ? (
                          <span className="text-[11px] font-semibold text-emerald-600">✓ जुळले</span>
                        ) : (
                          <span
                            className={`text-[11px] font-semibold ${
                              diff > 0 ? 'text-rose-600' : 'text-amber-700'
                            }`}
                          >
                            {diff > 0 ? `-${formatNumberIN(diff)}` : `+${formatNumberIN(Math.abs(diff))}`}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditRowModal(row)}
                          title="जलद संपादन (Quick Entry)"
                          className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canFullEdit && (
                          <button
                            type="button"
                            onClick={() => onDeleteRow(row)}
                            title="नोंद Delete करा"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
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

          {/* Sticky Bottom Filtered / Active Summary Bar */}
          {visibleSummary.teacherCount > 0 && isFiltered && (
            <tfoot className="sticky bottom-0 z-20 bg-slate-800 text-slate-100 font-bold border-t-2 border-slate-700 shadow-[0_-4px_12px_rgba(0,0,0,0.12)]">
              <tr>
                <td className="lg:sticky lg:left-0 lg:z-30 bg-slate-800 px-1 py-2.5 text-center border-r border-slate-700">
                  Σ
                </td>
                <td className="lg:sticky lg:left-[40px] lg:z-30 bg-slate-800 px-1.5 py-2.5 text-center border-r border-slate-700">
                  फिल्टर केलेली एकूण बेरीज
                </td>
                <td className="lg:sticky lg:left-[195px] lg:z-30 bg-slate-800 px-1.5 py-2.5 text-center border-r-2 border-slate-700">
                  {visibleSummary.teacherCount} शिक्षक
                </td>
                {visibleSocieties.map((soc) => (
                  <td key={soc.id} className="px-1.5 py-2.5 text-center tabular-nums border-r border-slate-700">
                    {formatNumberIN(visibleSummary.societyTotals[soc.index] ?? 0)}
                  </td>
                ))}
                <td className="px-1.5 py-2.5 text-center tabular-nums border-r border-slate-700 text-emerald-300">
                  {formatNumberIN(visibleSummary.sumTotal)}
                </td>
                <td className="px-1 py-2.5 text-center border-r border-slate-700">
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      visibleSummary.isMatch
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-200'
                    }`}
                  >
                    {visibleSummary.isMatch ? 'True' : 'False'}
                  </span>
                </td>
                <td className="px-1.5 py-2.5 text-center tabular-nums border-r border-slate-700 text-amber-300">
                  {formatNumberIN(visibleSummary.expectedTotal)}
                </td>
                <td className="px-1.5 py-2.5 text-center tabular-nums no-print text-rose-200">
                  {formatINR(visibleSummary.expectedTotal - visibleSummary.sumTotal)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

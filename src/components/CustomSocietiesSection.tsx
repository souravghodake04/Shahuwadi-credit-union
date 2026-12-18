import { Plus, Trash2, Wand2, Landmark } from 'lucide-react';
import type { CustomDeductionItem } from '../types/patsanstha';
import { formatINR } from '../utils/formatters';

interface CustomSocietiesSectionProps {
  items: CustomDeductionItem[];
  remaining: number;
  onChange: (items: CustomDeductionItem[]) => void;
}

export function CustomSocietiesSection({
  items,
  remaining,
  onChange,
}: CustomSocietiesSectionProps) {
  const handleAdd = () => {
    const nextItem: CustomDeductionItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      amount: 0,
    };
    onChange([...items, nextItem]);
  };

  const handleUpdateName = (id: string, name: string) => {
    onChange(items.map((item) => (item.id === id ? { ...item, name } : item)));
  };

  const handleUpdateAmount = (id: string, amount: number) => {
    onChange(
      items.map((item) => (item.id === id ? { ...item, amount } : item))
    );
  };

  const handleFillRemaining = (id: string) => {
    if (remaining <= 0) return;
    onChange(
      items.map((item) =>
        item.id === id
          ? { ...item, amount: Math.max(0, (item.amount || 0) + remaining) }
          : item
      )
    );
  };

  const handleRemove = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  return (
    <div className="pt-4 border-t border-slate-200/80">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-slate-800">
                इतर नवीन पतसंस्था / कपात (९ संस्था सोडून)
              </h4>
              {items.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 tabular-nums">
                  {items.length}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              वरील ९ संस्था सोडून कोणतीही वेगळी पतसंस्था असल्यास तिचे नाव व रक्कम येथे जोडा
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          नवीन संस्था जोडा
        </button>
      </div>

      {items.length === 0 ? (
        <div
          onClick={handleAdd}
          className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-blue-50/40 hover:border-blue-300 px-4 py-3.5 text-center cursor-pointer transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">
            ९ संस्थांव्यतिरिक्त कोणतीही वेगळी पतसंस्था जोडायची असल्यास{' '}
            <span className="font-bold text-blue-600">+ नवीन संस्था जोडा</span> वर क्लिक करा.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="p-3.5 rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/40 to-slate-50/80 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" />
                  <span className="text-[11px] font-bold text-blue-900">
                    अतिरिक्त संस्था #{idx + 1}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  title="ही संस्था हटवा"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="text"
                required
                value={item.name}
                onChange={(e) => handleUpdateName(item.id, e.target.value)}
                placeholder="पतसंस्थेचे नाव लिहा..."
                className="w-full px-3 py-1.5 text-xs font-semibold text-slate-900 bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={item.amount === 0 ? '' : item.amount}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => {
                    const val =
                      e.target.value === ''
                        ? 0
                        : Math.max(0, Number(e.target.value) || 0);
                    handleUpdateAmount(item.id, val);
                  }}
                  placeholder="रक्कम ₹"
                  className="w-full px-3 py-1.5 text-sm font-bold text-slate-900 bg-[#dde6f2] border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                {remaining > 0 && (
                  <button
                    type="button"
                    onClick={() => handleFillRemaining(item.id)}
                    title={`बाकी ${formatINR(remaining)} येथे भरा`}
                    className="px-2.5 py-1.5 rounded-xl bg-blue-100 hover:bg-blue-200 text-blue-800 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" /> बाकी
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

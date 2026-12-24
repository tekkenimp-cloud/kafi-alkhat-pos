import React, { useEffect, useState } from 'react';
import { Plus, Trash2, ReceiptText, Wallet } from 'lucide-react';
import type { Expense, ExpenseSource } from '../types/pos';
import { fmtDateTime, fmtMoney } from '../lib/format';
import { api } from '../lib/api';

interface ExpensesPageProps {
  activeShiftId: number | null;
  currency: string;
  cashierName: string;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const EXPENSE_CATEGORIES = [
  'مشتريات ومواد خام',
  'رواتب ويومية عمال',
  'كهرباء وماء وإنترنت',
  'إيجار',
  'صيانة ومعدات',
  'غاز ومستلزمات مطبخ',
  'سحب شخصي لصاحب الكافي',
  'أخرى',
];

const QUICK_PRESETS = [
  { title: 'شراء حليب وسكر', category: 'مشتريات ومواد خام' },
  { title: 'شراء بن / قهوة', category: 'مشتريات ومواد خام' },
  { title: 'خبز ومستلزمات سندوتشات', category: 'مشتريات ومواد خام' },
  { title: 'تعبئة غاز', category: 'غاز ومستلزمات مطبخ' },
  { title: 'يومية عامل', category: 'رواتب ويومية عمال' },
  { title: 'أكواب وأكياس سفري', category: 'مشتريات ومواد خام' },
];

export const ExpensesPage: React.FC<ExpensesPageProps> = ({
  activeShiftId,
  currency,
  cashierName,
  onDataChanged,
  onToast,
}) => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [scope, setScope] = useState<'shift' | 'all'>('shift');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState<ExpenseSource>('drawer_cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const list = await api.listExpenses(scope === 'shift' && activeShiftId ? { shift_id: activeShiftId } : undefined);
    setExpenses(list);
  };

  useEffect(() => {
    load();
  }, [scope, activeShiftId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !num || num <= 0) {
      onToast('يرجى كتابة وصف المصروف والمبلغ بشكل صحيح', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createExpense({
        category,
        title: title.trim(),
        amount: num,
        payment_source: source,
        notes: notes.trim(),
        created_by: cashierName,
      });
      setTitle('');
      setAmount('');
      setNotes('');
      await load();
      await onDataChanged();
      onToast('تم تسجيل المصروف وخصمه تلقائياً في تقفيلة اليوم', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تسجيل المصروف', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('هل تريد حذف هذا المصروف؟')) return;
    await api.deleteExpense(id);
    await load();
    await onDataChanged();
    onToast('تم حذف المصروف', 'info');
  };

  const totalAll = expenses.reduce((s, e) => s + e.amount, 0);
  const totalDrawer = expenses.filter((e) => e.payment_source === 'drawer_cash').reduce((s, e) => s + e.amount, 0);

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0] flex items-center gap-2">
            <ReceiptText className="w-6 h-6 text-[#C87D2F]" />
            <span>المصاريف والمشتريات اليومية</span>
          </h1>
          <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
            سجّل أي مصروف أو سحب نقدي ليُخصم تلقائياً من أرباح وجرد الدرج في تقفيلة اليوم
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-[#231812] p-1 rounded-xl border border-[#E5D1B8] dark:border-[#3D2B20]">
          <button
            type="button"
            onClick={() => setScope('shift')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${
              scope === 'shift' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : ''
            }`}
          >
            مصاريف اليوم الحالي
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${
              scope === 'all' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : ''
            }`}
          >
            كل المصاريف
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 overflow-hidden">
        {/* Add Expense Form */}
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-3.5 overflow-y-auto shadow-sm"
        >
          <h2 className="font-black text-base">تسجيل مصروف جديد</h2>

          <div>
            <div className="text-xs font-bold text-[#8F4E17] dark:text-[#D3B08A] mb-1.5">اختصارات سريعة:</div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => {
                    setTitle(p.title);
                    setCategory(p.category);
                  }}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F]"
                >
                  + {p.title}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">التصنيف</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-bold"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">وصف المصروف *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: شراء 2 كرتونة حليب، يومية عامل..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">المبلغ ({currency}) *</label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-base font-black tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">مصدر الدفع</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSource('drawer_cash')}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                  source === 'drawer_cash'
                    ? 'bg-[#2D1D14] text-white border-[#2D1D14] dark:bg-[#C87D2F]'
                    : 'bg-[#FAF6F0] dark:bg-[#1A110C] border-[#D3B08A]'
                }`}
              >
                من الدرج (كاش)
              </button>
              <button
                type="button"
                onClick={() => setSource('external')}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                  source === 'external'
                    ? 'bg-[#2D1D14] text-white border-[#2D1D14] dark:bg-[#C87D2F]'
                    : 'bg-[#FAF6F0] dark:bg-[#1A110C] border-[#D3B08A]'
                }`}
              >
                دفع خارجي / جيب
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">ملاحظات (اختياري)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="اسم المورد أو تفاصيل إضافية..."
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm shadow-md transition disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'جاري التسجيل...' : 'تسجيل المصروف'}</span>
          </button>
        </form>

        {/* Expenses Table */}
        <div className="lg:col-span-2 flex flex-col gap-3 overflow-hidden">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-[#8F4E17] dark:text-[#D3B08A]">إجمالي المصاريف المعروضة</div>
              <div className="text-2xl font-black text-red-600 tabular-nums mt-1">{fmtMoney(totalAll, currency)}</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-[#8F4E17] dark:text-[#D3B08A] flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5" /> مسحوب من درج الكاشير
              </div>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-300 tabular-nums mt-1">
                {fmtMoney(totalDrawer, currency)}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-auto rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 bg-[#2D1D14] text-white text-xs">
                <tr>
                  <th className="py-3 px-4">الوصف</th>
                  <th className="py-3 px-3">التصنيف</th>
                  <th className="py-3 px-3">المصدر</th>
                  <th className="py-3 px-3">المبلغ</th>
                  <th className="py-3 px-3">التاريخ</th>
                  <th className="py-3 px-3 text-center">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A] text-sm">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#8F4E17]/70 font-bold">
                      لا توجد مصاريف مسجلة في هذه الفترة
                    </td>
                  </tr>
                ) : (
                  expenses.map((e) => (
                    <tr key={e.id} className="hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16]">
                      <td className="py-2.5 px-4">
                        <div className="font-extrabold">{e.title}</div>
                        {e.notes && <div className="text-xs opacity-70">{e.notes}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-bold">{e.category}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            e.payment_source === 'drawer_cash'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {e.payment_source === 'drawer_cash' ? 'من الدرج' : 'خارجي'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-black text-red-600 tabular-nums">
                        {fmtMoney(e.amount, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-xs tabular-nums opacity-80">{fmtDateTime(e.created_at)}</td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDelete(e.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

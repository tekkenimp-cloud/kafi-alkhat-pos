import React, { useEffect, useState } from 'react';
import {
  Calculator,
  TrendingUp,
  TrendingDown,
  Printer,
  FileDown,
  Lock,
  History,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Wallet,
  CreditCard,
  BookUser,
  Receipt,
} from 'lucide-react';
import type { ShiftSummary } from '../types/pos';
import { fmtDateTime, fmtMoney } from '../lib/format';
import { api } from '../lib/api';

interface ClosingPageProps {
  activeShift: ShiftSummary | null;
  currency: string;
  cashierName: string;
  onGoToProducts: () => void;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ClosingPage: React.FC<ClosingPageProps> = ({
  activeShift,
  currency,
  cashierName,
  onGoToProducts,
  onDataChanged,
  onToast,
}) => {
  const [tab, setTab] = useState<'current' | 'history'>('current');
  const [history, setHistory] = useState<ShiftSummary[]>([]);
  const [selectedHistory, setSelectedHistory] = useState<ShiftSummary | null>(null);

  const [openingCashInput, setOpeningCashInput] = useState('');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [nextOpeningCash, setNextOpeningCash] = useState('0');
  const [closingNotes, setClosingNotes] = useState('');
  const [closingNow, setClosingNow] = useState(false);

  useEffect(() => {
    if (activeShift) {
      setOpeningCashInput(String(activeShift.opening_cash || 0));
      setCountedCashInput(String(activeShift.expected_cash || 0));
    }
  }, [activeShift?.id, activeShift?.expected_cash]);

  const loadHistory = async () => {
    try {
      const list = await api.listClosedShifts(60);
      setHistory(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (tab === 'history') loadHistory();
  }, [tab]);

  const handleSaveOpeningCash = async () => {
    try {
      await api.updateOpeningCash(Math.max(0, Number(openingCashInput || 0)));
      await onDataChanged();
      onToast('تم تحديث رصيد الدرج الافتتاحي', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تحديث الرصيد', 'error');
    }
  };

  const handleRecalculateCosts = async () => {
    try {
      await api.recalculateActiveShiftCosts();
      await onDataChanged();
      onToast('تم تحديث تكلفة الجملة لمبيعات اليوم حسب أحدث الأسعار', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر التحديث', 'error');
    }
  };

  const handleCloseDay = async (andPrint: boolean) => {
    if (!activeShift) return;
    if (
      !window.confirm(
        `هل أنت متأكد من اعتماد تقفيلة اليوم (الوردية #${activeShift.id}) وإغلاق الحساب؟ سيتم حفظ التقرير في الأرشيف وفتح وردية جديدة.`
      )
    ) {
      return;
    }
    setClosingNow(true);
    try {
      const res = await api.closeActiveShift({
        closing_cash_counted: Number(countedCashInput || 0),
        notes: closingNotes.trim(),
        closed_by: cashierName,
        next_opening_cash: Math.max(0, Number(nextOpeningCash || 0)),
      });
      await onDataChanged();
      setClosingNotes('');
      onToast(`تم اعتماد تقفيلة اليوم بنجاح (الوردية #${res.closedShift.id}) وفتح يوم جديد`, 'success');
      if (andPrint) {
        try {
          await api.printShiftClosing(res.closedShift.id);
        } catch {
          // non-fatal
        }
      }
      setTab('history');
      await loadHistory();
      setSelectedHistory(res.closedShift);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر إغلاق اليوم', 'error');
    } finally {
      setClosingNow(false);
    }
  };

  const shift = tab === 'history' && selectedHistory ? selectedHistory : activeShift;
  const countedNum = Number(countedCashInput || 0);
  const liveDiff = activeShift ? Math.round((countedNum - activeShift.expected_cash) * 100) / 100 : 0;

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0] flex items-center gap-2">
            <Calculator className="w-6 h-6 text-[#C87D2F]" />
            <span>تقفيلة اليوم وحساب الربح والخسارة</span>
          </h1>
          <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
            ملخص شامل لمبيعاتك، تكلفة الجملة، المصاريف، وجرد الدرج لتعرف صافي ربحك أو خسارتك بدقة
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-[#231812] p-1 rounded-xl border border-[#E5D1B8] dark:border-[#3D2B20]">
          <button
            type="button"
            onClick={() => {
              setTab('current');
              setSelectedHistory(null);
            }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold transition ${
              tab === 'current' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : 'text-[#5C3418] dark:text-[#D3B08A]'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>تقفيلة اليوم الحالية</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold transition ${
              tab === 'history' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : 'text-[#5C3418] dark:text-[#D3B08A]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>أرشيف التقفيلات السابقة</span>
          </button>
        </div>
      </div>

      {tab === 'history' && !selectedHistory ? (
        <div className="flex-1 overflow-auto rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
          {history.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-8 text-[#8F4E17]">
              <History className="w-12 h-12 mb-2 opacity-40" />
              <div className="font-extrabold text-lg">لا توجد تقفيلات مؤرشفة بعد</div>
              <p className="text-sm mt-1">عند إغلاق يوم عملك من "تقفيلة اليوم الحالية" سيتم حفظ التقرير هنا تلقائياً.</p>
            </div>
          ) : (
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 bg-[#2D1D14] text-white text-xs">
                <tr>
                  <th className="py-3 px-4">الوردية</th>
                  <th className="py-3 px-3">فترة العمل</th>
                  <th className="py-3 px-3">الفواتير</th>
                  <th className="py-3 px-3">إجمالي المبيعات</th>
                  <th className="py-3 px-3">تكلفة الجملة</th>
                  <th className="py-3 px-3">المصاريف</th>
                  <th className="py-3 px-3">صافي النتيجة</th>
                  <th className="py-3 px-3">الدرج</th>
                  <th className="py-3 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A] text-sm">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16]">
                    <td className="py-3 px-4 font-black">#{h.id}</td>
                    <td className="py-3 px-3 text-xs font-semibold tabular-nums">
                      <div>من: {fmtDateTime(h.opened_at)}</div>
                      <div>إلى: {fmtDateTime(h.closed_at)}</div>
                    </td>
                    <td className="py-3 px-3 font-bold tabular-nums">{h.orders_count}</td>
                    <td className="py-3 px-3 font-extrabold tabular-nums">{fmtMoney(h.total_sales, currency)}</td>
                    <td className="py-3 px-3 font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                      {fmtMoney(h.total_cost, currency)}
                    </td>
                    <td className="py-3 px-3 font-bold text-red-600 tabular-nums">
                      {fmtMoney(h.total_expenses, currency)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black tabular-nums ${
                          h.net_profit >= 0
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                        }`}
                      >
                        {h.net_profit >= 0 ? 'رابح ' : 'خاسر '}
                        {fmtMoney(h.net_profit, currency)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs font-bold tabular-nums">
                      {h.cash_difference === 0 ? (
                        <span className="text-emerald-600">متطابق ✓</span>
                      ) : h.cash_difference > 0 ? (
                        <span className="text-sky-600">فائض +{h.cash_difference.toFixed(2)}</span>
                      ) : (
                        <span className="text-red-600">عجز {h.cash_difference.toFixed(2)}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedHistory(h)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#2D1D14] text-white hover:bg-[#C87D2F] transition"
                        >
                          التفاصيل
                        </button>
                        <button
                          type="button"
                          onClick={() => api.printShiftClosing(h.id)}
                          className="p-1.5 rounded-lg bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-[#C87D2F] hover:text-white transition"
                          title="طباعة"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => api.exportShiftPdf(h.id)}
                          className="p-1.5 rounded-lg bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-[#C87D2F] hover:text-white transition"
                          title="تصدير PDF"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : shift ? (
        <div className="flex-1 overflow-y-auto space-y-4 pb-6 pl-1">
          {tab === 'history' && selectedHistory && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300">
              <span className="text-sm font-extrabold">
                عرض أرشيف تقفيلة الوردية #{selectedHistory.id} ({fmtDateTime(selectedHistory.closed_at)})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => api.printShiftClosing(selectedHistory.id)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#2D1D14] text-white"
                >
                  <Printer className="w-3.5 h-3.5" /> طباعة
                </button>
                <button
                  type="button"
                  onClick={() => api.exportShiftPdf(selectedHistory.id)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C87D2F] text-white"
                >
                  <FileDown className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedHistory(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-[#231812] border border-[#D3B08A]"
                >
                  رجوع للأرشيف
                </button>
              </div>
            </div>
          )}

          {/* Warning if sold items have 0 wholesale cost */}
          {tab === 'current' && shift.items_without_cost_count > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-bold">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  يوجد <strong>{shift.items_without_cost_count}</strong> أصناف مباعة اليوم بدون سعر جملة مسجل — أدخل أسعار الجملة من شاشة المنتجات ثم اضغط "تحديث التكلفة" ليحسب صافي الربح الحقيقي.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGoToProducts}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700"
                >
                  إدخال أسعار الجملة
                </button>
                <button
                  type="button"
                  onClick={handleRecalculateCosts}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2D1D14] text-white font-bold hover:bg-[#3F281C]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  تحديث تكلفة اليوم
                </button>
              </div>
            </div>
          )}

          {/* HERO NET PROFIT / LOSS CARD */}
          <div
            className={`rounded-2xl p-6 border-2 shadow-md flex flex-wrap items-center justify-between gap-4 ${
              shift.net_profit > 0
                ? 'bg-gradient-to-l from-emerald-50 to-white dark:from-emerald-950/45 dark:to-[#231812] border-emerald-400 dark:border-emerald-700'
                : shift.net_profit < 0
                  ? 'bg-gradient-to-l from-red-50 to-white dark:from-red-950/45 dark:to-[#231812] border-red-400 dark:border-red-700'
                  : 'bg-white dark:bg-[#231812] border-[#D3B08A] dark:border-[#4A3528]'
            }`}
          >
            <div className="flex items-center gap-4">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow ${
                  shift.net_profit >= 0 ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}
              >
                {shift.net_profit >= 0 ? <TrendingUp className="w-8 h-8" /> : <TrendingDown className="w-8 h-8" />}
              </div>
              <div>
                <div className="text-xs font-extrabold text-[#5C3418] dark:text-[#D3B08A]">
                  الوردية #{shift.id} • بدأت {fmtDateTime(shift.opened_at)}
                </div>
                <div
                  className={`text-2xl sm:text-3xl font-black mt-0.5 ${
                    shift.net_profit > 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : shift.net_profit < 0
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-[#2D1D14] dark:text-white'
                  }`}
                >
                  {shift.net_profit > 0
                    ? 'نتيجة اليوم: رابح بحمد الله ✓'
                    : shift.net_profit < 0
                      ? 'نتيجة اليوم: خاسر (المصاريف والتكلفة أعلى من المبيعات)'
                      : 'نتيجة اليوم: متعادل (لا ربح ولا خسارة)'}
                </div>
                <div className="text-xs font-bold text-[#5C3418] dark:text-[#D3B08A] mt-1 tabular-nums">
                  المبيعات ({fmtMoney(shift.total_sales, currency)}) − تكلفة الجملة ({fmtMoney(shift.total_cost, currency)}) − المصاريف ({fmtMoney(shift.total_expenses, currency)})
                </div>
              </div>
            </div>

            <div className="text-left">
              <div className="text-xs font-bold text-[#5C3418] dark:text-[#D3B08A]">صافي الربح / الخسارة</div>
              <div
                className={`text-3xl sm:text-4xl font-black tabular-nums ${
                  shift.net_profit >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'
                }`}
              >
                {shift.net_profit > 0 ? '+' : ''}
                {fmtMoney(shift.net_profit, currency)}
              </div>
              <div className="text-xs font-extrabold text-[#8F4E17] dark:text-[#D3B08A] tabular-nums">
                هامش الربح الصافي: {shift.profit_margin}%
              </div>
            </div>
          </div>

          {/* 4 Financial KPI Cards */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="flex items-center justify-between text-xs font-bold text-[#8F4E17] dark:text-[#D3B08A]">
                <span>إجمالي المبيعات</span>
                <Receipt className="w-4 h-4 text-[#C87D2F]" />
              </div>
              <div className="text-2xl font-black mt-1.5 tabular-nums text-[#1C130E] dark:text-white">
                {fmtMoney(shift.total_sales, currency)}
              </div>
              <div className="text-xs font-semibold text-[#5C3418] dark:text-[#D3B08A] mt-1">
                {shift.orders_count} فاتورة • {shift.returns_count || 0} استرجاع ({fmtMoney(shift.total_returns || 0, currency)})
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-300">إجمالي سعر الجملة (التكلفة)</div>
              <div className="text-2xl font-black mt-1.5 tabular-nums text-amber-700 dark:text-amber-300">
                {fmtMoney(shift.total_cost, currency)}
              </div>
              <div className="text-xs font-semibold text-[#5C3418] dark:text-[#D3B08A] mt-1 tabular-nums">
                مجمل الربح قبل المصاريف: {fmtMoney(shift.gross_profit, currency)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-red-600 dark:text-red-400">إجمالي المصاريف اليومية</div>
              <div className="text-2xl font-black mt-1.5 tabular-nums text-red-600 dark:text-red-400">
                {fmtMoney(shift.total_expenses, currency)}
              </div>
              <div className="text-xs font-semibold text-[#5C3418] dark:text-[#D3B08A] mt-1 tabular-nums">
                من الدرج: {fmtMoney(shift.cash_expenses, currency)} • خارجي: {fmtMoney(shift.external_expenses, currency)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-sky-700 dark:text-sky-300">الخصومات وتحصيل الديون</div>
              <div className="text-2xl font-black mt-1.5 tabular-nums text-sky-700 dark:text-sky-300">
                {fmtMoney(shift.debt_payments_cash + shift.debt_payments_card, currency)}
              </div>
              <div className="text-xs font-semibold text-[#5C3418] dark:text-[#D3B08A] mt-1 tabular-nums">
                خصومات ممنوحة اليوم: {fmtMoney(shift.total_discounts, currency)}
              </div>
            </div>
          </div>

          {/* Payment Breakdown + Cash Drawer Reconciliation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Payment Breakdown */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-3">
              <h3 className="font-black text-base text-[#1C130E] dark:text-white">تفصيل طرق الدفع اليوم</h3>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35">
                  <span className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                    <Wallet className="w-4 h-4" /> مبيعات الكاش (النقدي)
                  </span>
                  <span className="font-black tabular-nums">{fmtMoney(shift.cash_sales, currency)}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-sky-50 dark:bg-sky-950/35">
                  <span className="flex items-center gap-2 font-bold text-sky-800 dark:text-sky-300">
                    <CreditCard className="w-4 h-4" /> مبيعات البطاقة / المصرفي
                  </span>
                  <span className="font-black tabular-nums">{fmtMoney(shift.card_sales, currency)}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35">
                  <span className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                    <BookUser className="w-4 h-4" /> مبيعات على الحساب (آجل / دين)
                  </span>
                  <span className="font-black tabular-nums">{fmtMoney(shift.credit_sales, currency)}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C]">
                  <span className="font-bold text-[#5C3418] dark:text-[#D3B08A]">تحصيلات ديون سابقة (كاش بالدرج)</span>
                  <span className="font-black tabular-nums">{fmtMoney(shift.debt_payments_cash, currency)}</span>
                </div>
              </div>
            </div>

            {/* Cash Drawer Reconciliation & Close Action */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-3">
              <h3 className="font-black text-base text-[#1C130E] dark:text-white">جرد ومطابقة الدرج (الصندوق)</h3>

              {tab === 'current' && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-[#5C3418] dark:text-[#D3B08A] shrink-0">
                    رصيد البداية في الدرج:
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] font-bold tabular-nums text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleSaveOpeningCash}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#2D1D14] text-white hover:bg-[#C87D2F] transition"
                  >
                    حفظ
                  </button>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#2D1D14] text-white flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#E5D1B8]">المفروض يكون موجود في الدرج الآن</div>
                  <div className="text-[11px] opacity-75">رصيد البداية + كاش المبيعات + كاش الديون − مصاريف الدرج</div>
                </div>
                <div className="text-2xl font-black text-[#F4B860] tabular-nums">
                  {fmtMoney(shift.expected_cash, currency)}
                </div>
              </div>

              {tab === 'current' ? (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">المبلغ الفعلي المعدود في الدرج ({currency})</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={countedCashInput}
                        onChange={(e) => setCountedCashInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border-2 border-[#C87D2F] bg-[#FAF6F0] dark:bg-[#1A110C] font-black text-base tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">رصيد بداية الوردية القادمة ({currency})</label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={nextOpeningCash}
                        onChange={(e) => setNextOpeningCash(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] font-bold text-base tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Live Surplus / Shortage Pill */}
                  <div
                    className={`flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-extrabold ${
                      liveDiff === 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : liveDiff > 0
                          ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                          : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      حالة مطابقة الدرج:
                    </span>
                    <span className="tabular-nums text-sm">
                      {liveDiff === 0
                        ? 'متطابق 100% ✓'
                        : liveDiff > 0
                          ? `فائض +${fmtMoney(liveDiff, currency)}`
                          : `عجز ${fmtMoney(liveDiff, currency)}`}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={closingNotes}
                    onChange={(e) => setClosingNotes(e.target.value)}
                    placeholder="ملاحظات التقفيلة (اختياري)..."
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528]"
                  />

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={closingNow}
                      onClick={() => handleCloseDay(true)}
                      className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-lg transition disabled:opacity-50"
                    >
                      <Lock className="w-4 h-4" />
                      <span>اعتماد التقفيلة وطباعة</span>
                    </button>
                    <button
                      type="button"
                      disabled={closingNow}
                      onClick={() => handleCloseDay(false)}
                      className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-black text-sm shadow-lg transition disabled:opacity-50"
                    >
                      <Lock className="w-4 h-4" />
                      <span>اعتماد التقفيلة فقط</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between p-2.5 rounded-lg bg-[#FAF6F0] dark:bg-[#1A110C]">
                    <span>المبلغ الفعلي المعدود:</span>
                    <strong className="tabular-nums">{fmtMoney(shift.closing_cash_counted, currency)}</strong>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-lg bg-[#FAF6F0] dark:bg-[#1A110C]">
                    <span>الفرق:</span>
                    <strong className="tabular-nums">{fmtMoney(shift.cash_difference, currency)}</strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Per-Worker / Cashier Sales Breakdown (Owner Cash Handoff Control) */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
            <h3 className="font-black text-sm mb-3 flex items-center justify-between">
              <span>👥 ملخص مبيعات كل عامل اليوم (لتسليم الكاش والدرج)</span>
              <span className="text-xs font-bold text-[#8F4E17] dark:text-[#D3B08A]">
                {(shift.cashiers || []).length} مستخدم نشط في هذه الوردية
              </span>
            </h3>
            <table className="w-full text-right text-xs">
              <thead className="border-b border-[#E5D1B8] dark:border-[#3D2B20] text-[#8F4E17] dark:text-[#D3B08A]">
                <tr>
                  <th className="py-2">العامل / الحساب</th>
                  <th className="py-2">رقم الهاتف</th>
                  <th className="py-2">الفواتير</th>
                  <th className="py-2">مبيعات الكاش (المطلوب منه)</th>
                  <th className="py-2">بطاقة / مصرف</th>
                  <th className="py-2">على الحساب</th>
                  <th className="py-2">إجمالي مبيعاته</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                {!shift.cashiers || shift.cashiers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center opacity-60">
                      لا توجد مبيعات مسجلة بعد في هذه الوردية
                    </td>
                  </tr>
                ) : (
                  shift.cashiers.map((c, idx) => (
                    <tr key={`${c.cashier_name}-${idx}`}>
                      <td className="py-2.5 font-extrabold">{c.cashier_name}</td>
                      <td className="py-2.5 font-mono opacity-80" dir="ltr" style={{ textAlign: 'right' }}>
                        {c.cashier_phone || '-'}
                      </td>
                      <td className="py-2.5 font-bold tabular-nums">{c.orders_count}</td>
                      <td className="py-2.5 font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {fmtMoney(c.cash_sales, currency)}
                      </td>
                      <td className="py-2.5 tabular-nums">{fmtMoney(c.card_sales, currency)}</td>
                      <td className="py-2.5 tabular-nums text-amber-700 dark:text-amber-300">
                        {fmtMoney(c.credit_sales, currency)}
                      </td>
                      <td className="py-2.5 font-black tabular-nums">{fmtMoney(c.total_sales, currency)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Breakdowns: Categories & Top Products */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <h3 className="font-black text-sm mb-3">المبيعات والأرباح حسب القسم</h3>
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[#E5D1B8] dark:border-[#3D2B20] text-[#8F4E17] dark:text-[#D3B08A]">
                  <tr>
                    <th className="py-2">القسم</th>
                    <th className="py-2">الكمية</th>
                    <th className="py-2">المبيعات</th>
                    <th className="py-2">الجملة</th>
                    <th className="py-2">الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {shift.categories.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center opacity-60">
                        لا توجد مبيعات في هذه الوردية بعد
                      </td>
                    </tr>
                  ) : (
                    shift.categories.map((c) => (
                      <tr key={c.category_id}>
                        <td className="py-2 font-bold">{c.category_name}</td>
                        <td className="py-2 tabular-nums">{c.qty}</td>
                        <td className="py-2 font-bold tabular-nums">{fmtMoney(c.revenue, currency)}</td>
                        <td className="py-2 tabular-nums text-amber-700 dark:text-amber-300">
                          {fmtMoney(c.cost, currency)}
                        </td>
                        <td className="py-2 font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {fmtMoney(c.profit, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <h3 className="font-black text-sm mb-3">الأصناف الأكثر مبيعاً اليوم</h3>
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[#E5D1B8] dark:border-[#3D2B20] text-[#8F4E17] dark:text-[#D3B08A]">
                  <tr>
                    <th className="py-2">الصنف</th>
                    <th className="py-2">الكمية</th>
                    <th className="py-2">المبيعات</th>
                    <th className="py-2">الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {shift.top_products.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center opacity-60">
                        لا توجد أصناف مباعة بعد
                      </td>
                    </tr>
                  ) : (
                    shift.top_products.map((p) => (
                      <tr key={p.product_id}>
                        <td className="py-2 font-bold">{p.product_name}</td>
                        <td className="py-2 font-black tabular-nums">{p.qty}</td>
                        <td className="py-2 font-bold tabular-nums">{fmtMoney(p.revenue, currency)}</td>
                        <td className="py-2 font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {fmtMoney(p.profit, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

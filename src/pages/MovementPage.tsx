import React, { useEffect, useState } from 'react';
import {
  Activity,
  RotateCcw,
  Printer,
  Wallet,
  CreditCard,
  BookUser,
  Receipt,
  RefreshCw,
  Users,
  LogOut,
} from 'lucide-react';
import type { MovementSummary, PublicUserAccount } from '../types/pos';
import { fmtDateTime, fmtMoney, paymentLabel } from '../lib/format';
import { api } from '../lib/api';

interface MovementPageProps {
  currency: string;
  isAdmin: boolean;
  canRefund: boolean;
  onEndShift: () => void;
  onOpenReturn: (orderId?: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  refreshTrigger: number;
}

export const MovementPage: React.FC<MovementPageProps> = ({
  currency,
  isAdmin,
  canRefund,
  onEndShift,
  onOpenReturn,
  onToast,
  refreshTrigger,
}) => {
  const [movement, setMovement] = useState<MovementSummary | null>(null);
  const [workers, setWorkers] = useState<PublicUserAccount[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('all');
  const [tab, setTab] = useState<'invoices' | 'items' | 'returns'>('invoices');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const cashierId = isAdmin && selectedWorkerId !== 'all' ? Number(selectedWorkerId) : null;
      const [mov, pubs] = await Promise.all([
        api.getMovement(isAdmin ? { cashier_id: cashierId } : undefined),
        isAdmin ? api.listPublicUsers() : Promise.resolve([]),
      ]);
      setMovement(mov);
      if (isAdmin) setWorkers(pubs);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تحميل حركة المبيعات', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedWorkerId, refreshTrigger]);

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0] flex items-center gap-2">
            <Activity className="w-6 h-6 text-[#C87D2F]" />
            <span>الحركة اليومية والمبيعات</span>
          </h1>
          <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
            {movement?.scope_label || 'متابعة ما تم بيعه واسترجاعه وصافي الكاش المطلوب عند التقفيل'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && workers.length > 0 && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] rounded-xl px-3 py-1.5">
              <Users className="w-4 h-4 text-[#C87D2F]" />
              <select
                value={selectedWorkerId}
                onChange={(e) => setSelectedWorkerId(e.target.value)}
                className="bg-transparent text-xs font-extrabold focus:outline-none"
              >
                <option value="all">جميع الموظفين</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.role === 'admin' ? '👑 ' : '👤 '}
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {canRefund && (
            <button
              type="button"
              onClick={() => onOpenReturn(undefined)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>استرجاع فاتورة / صنف</span>
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              try {
                const cid = isAdmin && selectedWorkerId !== 'all' ? Number(selectedWorkerId) : null;
                await api.printWorkerShiftSlip(cid);
                onToast('تم إرسال ملخص التوكة للطباعة', 'success');
              } catch (err: unknown) {
                onToast(err instanceof Error ? err.message : 'تعذر الطباعة', 'error');
              }
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2D1D14] hover:bg-[#3F281C] dark:bg-[#C87D2F] text-white font-extrabold text-xs shadow transition"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة ملخص التوكة</span>
          </button>

          <button
            type="button"
            onClick={onEndShift}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow transition"
          >
            <LogOut className="w-4 h-4" />
            <span>إنهاء التوكة</span>
          </button>

          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F]"
            title="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {movement && (
        <>
          {/* Summary KPI Cards — Exact sales, returns & net cash to hand over (NO wholesale cost leaked!) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-gradient-to-l from-[#2D1D14] to-[#1C130E] text-white border border-[#4A3528] shadow">
              <div className="text-xs font-bold text-[#E5D1B8] flex items-center justify-between">
                <span>الصافي (صافي المبيعات)</span>
                <Receipt className="w-4 h-4 text-[#F4B860]" />
              </div>
              <div className="text-2xl font-black text-[#F4B860] tabular-nums mt-1">
                {fmtMoney(movement.net_sales, currency)}
              </div>
              <div className="text-[11px] text-[#E5D1B8]/80 mt-0.5 tabular-nums">
                {movement.orders_count} فاتورة • إجمالي: {fmtMoney(movement.gross_sales, currency)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-400 dark:border-emerald-700">
              <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                <span>صافي الكاش بالدرج</span>
                <Wallet className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-1">
                {fmtMoney(movement.net_cash, currency)}
              </div>
              <div className="text-[11px] font-bold text-emerald-800/75 dark:text-emerald-300/75 mt-0.5 tabular-nums">
                مبيعات كاش {fmtMoney(movement.cash_sales, currency)} − استرجاع {fmtMoney(movement.cash_returns, currency)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-red-600 flex items-center justify-between">
                <span>إجمالي الاسترجاعات</span>
                <RotateCcw className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-red-600 tabular-nums mt-1">
                {fmtMoney(movement.total_returns, currency)}
              </div>
              <div className="text-[11px] opacity-75 mt-0.5">{movement.returns_count} عملية استرجاع</div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-sky-700 dark:text-sky-300">
                <span className="flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" /> بطاقة / مصرف:
                </span>
                <strong className="tabular-nums">{fmtMoney(movement.net_card, currency)}</strong>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-300 pt-1 border-t border-[#F2E8DA] dark:border-[#34241A]">
                <span className="flex items-center gap-1">
                  <BookUser className="w-3.5 h-3.5" /> على الحساب:
                </span>
                <strong className="tabular-nums">{fmtMoney(movement.net_credit, currency)}</strong>
              </div>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="flex items-center gap-2 bg-white dark:bg-[#231812] p-1 rounded-xl border border-[#E5D1B8] dark:border-[#3D2B20] w-fit">
            <button
              type="button"
              onClick={() => setTab('invoices')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition ${
                tab === 'invoices' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : ''
              }`}
            >
              الفواتير المباعة ({movement.orders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('items')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition ${
                tab === 'items' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : ''
              }`}
            >
              ملخص الأصناف المباعة ({movement.items_sold.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('returns')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition ${
                tab === 'returns' ? 'bg-red-600 text-white' : ''
              }`}
            >
              سجل الاسترجاعات ({movement.returns.length})
            </button>
          </div>

          {/* Content Table */}
          <div className="flex-1 overflow-auto rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
            {tab === 'invoices' && (
              <table className="w-full text-right border-collapse text-xs">
                <thead className="sticky top-0 bg-[#2D1D14] text-white">
                  <tr>
                    <th className="py-3 px-4">الفاتورة</th>
                    <th className="py-3 px-3">الوقت</th>
                    {isAdmin && <th className="py-3 px-3">البائع</th>}
                    <th className="py-3 px-3">الأصناف</th>
                    <th className="py-3 px-3">الدفع</th>
                    <th className="py-3 px-3">الإجمالي</th>
                    <th className="py-3 px-3">الحالة</th>
                    <th className="py-3 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {movement.orders.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center font-bold opacity-60 text-sm">
                        لا توجد مبيعات مسجلة في هذه الوردية بعد
                      </td>
                    </tr>
                  ) : (
                    movement.orders.map((o) => {
                      const canReturnOrder = canRefund && (o.status === 'completed' || o.status === 'partially_returned');
                      return (
                        <tr key={o.id} className="hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16]">
                          <td className="py-2.5 px-4">
                            <div className="font-black text-sm">{o.invoice_no}</div>
                            <div className="opacity-70">
                              {o.order_type === 'dine_in' && o.table_no ? `طاولة ${o.table_no}` : 'سفري'}
                              {o.customer_name ? ` • ${o.customer_name}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">{fmtDateTime(o.created_at)}</td>
                          {isAdmin && <td className="py-2.5 px-3 font-bold">{o.cashier_name}</td>}
                          <td className="py-2.5 px-3 max-w-[260px]">
                            {(o.items || []).map((i) => `${i.product_name} ×${i.qty}`).join('، ')}
                          </td>
                          <td className="py-2.5 px-3 font-bold">{paymentLabel(o.payment_method)}</td>
                          <td className="py-2.5 px-3 tabular-nums">
                            <div className="font-black text-sm">{fmtMoney(o.total, currency)}</div>
                            {(o.returned_total || 0) > 0 && (
                              <div className="text-[11px] font-bold text-red-600">
                                مسترجع: −{fmtMoney(o.returned_total, currency)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full font-extrabold ${
                                o.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : o.status === 'partially_returned'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              }`}
                            >
                              {o.status === 'completed'
                                ? 'مكتملة'
                                : o.status === 'partially_returned'
                                  ? 'مسترجع جزئياً'
                                  : o.status === 'returned'
                                    ? 'مسترجع بالكامل'
                                    : 'ملغاة'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => api.printReceipt(o.id)}
                                className="p-1.5 rounded-lg bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-[#C87D2F] hover:text-white transition"
                                title="إعادة طباعة"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              {canReturnOrder && (
                                <button
                                  type="button"
                                  onClick={() => onOpenReturn(o.id)}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 hover:bg-red-600 hover:text-white font-extrabold transition"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>استرجاع</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {tab === 'items' && (
              <table className="w-full text-right border-collapse text-xs">
                <thead className="sticky top-0 bg-[#2D1D14] text-white">
                  <tr>
                    <th className="py-3 px-4">الصنف</th>
                    <th className="py-3 px-3">القسم</th>
                    <th className="py-3 px-3">المباع</th>
                    <th className="py-3 px-3">المسترجع</th>
                    <th className="py-3 px-3">صافي الكمية</th>
                    <th className="py-3 px-4">صافي القيمة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {movement.items_sold.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center font-bold opacity-60 text-sm">
                        لا توجد أصناف مباعة بعد
                      </td>
                    </tr>
                  ) : (
                    movement.items_sold.map((it) => (
                      <tr key={it.product_id} className="hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16]">
                        <td className="py-2.5 px-4 font-extrabold text-sm">{it.product_name}</td>
                        <td className="py-2.5 px-3 opacity-80">{it.category_name}</td>
                        <td className="py-2.5 px-3 font-bold tabular-nums">{it.qty}</td>
                        <td className="py-2.5 px-3 font-bold text-red-600 tabular-nums">
                          {it.returned_qty > 0 ? `−${it.returned_qty}` : '0'}
                        </td>
                        <td className="py-2.5 px-3 font-black text-sm tabular-nums">{it.net_qty}</td>
                        <td className="py-2.5 px-4 font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {fmtMoney(it.net_revenue, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === 'returns' && (
              <table className="w-full text-right border-collapse text-xs">
                <thead className="sticky top-0 bg-red-900 text-white">
                  <tr>
                    <th className="py-3 px-4">رقم الاسترجاع</th>
                    <th className="py-3 px-3">الفاتورة الأصلية</th>
                    <th className="py-3 px-3">الأصناف المسترجعة</th>
                    <th className="py-3 px-3">السبب</th>
                    <th className="py-3 px-3">المبلغ المسترجع</th>
                    <th className="py-3 px-3">المسؤول</th>
                    <th className="py-3 px-4 text-center">طباعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {movement.returns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center font-bold opacity-60 text-sm">
                        لا توجد عمليات استرجاع في هذه الوردية
                      </td>
                    </tr>
                  ) : (
                    movement.returns.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16]">
                        <td className="py-2.5 px-4 font-black">{r.return_no}</td>
                        <td className="py-2.5 px-3 font-bold">{r.invoice_no}</td>
                        <td className="py-2.5 px-3">
                          {(r.items || []).map((i) => `${i.product_name} ×${i.qty}`).join('، ')}
                        </td>
                        <td className="py-2.5 px-3">{r.reason}</td>
                        <td className="py-2.5 px-3 font-black text-red-600 tabular-nums">
                          −{fmtMoney(r.total_refund, currency)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold">{r.cashier_name}</div>
                          <div className="opacity-65 tabular-nums">{fmtDateTime(r.created_at)}</div>
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => api.printReturnReceipt(r.id)}
                            className="p-1.5 rounded-lg bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-red-600 hover:text-white transition"
                            title="طباعة إيصال الاسترجاع"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
};

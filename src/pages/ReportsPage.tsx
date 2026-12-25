import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Receipt,
  Printer,
  Ban,
  Download,
  Search,
  Clock,
  TrendingUp,
  RotateCcw,
} from 'lucide-react';
import type { AnalyticsReport, Order, PublicUserAccount } from '../types/pos';
import { daysAgoIso, fmtDateTime, fmtMoney, paymentLabel, todayIso } from '../lib/format';
import { api } from '../lib/api';

interface ReportsPageProps {
  currency: string;
  onOpenReturn: (orderId: number) => void;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ currency, onOpenReturn, onDataChanged, onToast }) => {
  const [tab, setTab] = useState<'analytics' | 'invoices'>('analytics');
  const [fromDate, setFromDate] = useState(daysAgoIso(6));
  const [toDate, setToDate] = useState(todayIso());
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [workers, setWorkers] = useState<PublicUserAccount[]>([]);
  const [workerFilter, setWorkerFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState('all');

  const loadData = async () => {
    try {
      const [rep, ord, pubs] = await Promise.all([
        api.getAnalytics(fromDate, toDate),
        api.listOrders({
          from: fromDate,
          to: toDate,
          cashier_id: workerFilter !== 'all' ? Number(workerFilter) : undefined,
          search: search.trim(),
          payment_method: payFilter,
          limit: 250,
        }),
        api.listPublicUsers(),
      ]);
      setReport(rep);
      setOrders(ord);
      setWorkers(pubs);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تحميل التقارير', 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [fromDate, toDate, payFilter, workerFilter]);

  const setQuickRange = (days: number) => {
    setFromDate(days === 0 ? todayIso() : daysAgoIso(days));
    setToDate(todayIso());
  };

  const handleVoidOrder = async (o: Order) => {
    const reason = window.prompt(`سبب إلغاء الفاتورة ${o.invoice_no}:`, 'إلغاء بناءً على طلب الزبون');
    if (reason === null) return;
    try {
      await api.voidOrder(o.id, reason || 'إلغاء فاتورة');
      await loadData();
      await onDataChanged();
      onToast(`تم إلغاء الفاتورة ${o.invoice_no} وإرجاع حسابها ومخزونها`, 'info');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر الإلغاء', 'error');
    }
  };

  const handleExportExcel = async () => {
    try {
      const res = await api.exportOrdersCsv(fromDate, toDate);
      if (res.saved) {
        onToast('تم تصدير تقرير الفواتير بنجاح (يفتح مباشرة في Excel)', 'success');
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر التصدير', 'error');
    }
  };

  const maxDailySales = Math.max(1, ...(report?.daily_series.map((d) => d.sales) || [1]));
  const maxHourlySales = Math.max(1, ...(report?.hourly_series.map((h) => h.sales) || [1]));

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0] flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[#C87D2F]" />
            <span>الفواتير والتقارير والأرباح</span>
          </h1>
          <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
            راقب أداء كافي الخط، ساعات الذروة، أرباحك الصافية، وسجل جميع الفواتير
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow transition"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>

          <div className="flex items-center gap-1 bg-white dark:bg-[#231812] p-1 rounded-xl border border-[#E5D1B8] dark:border-[#3D2B20]">
            <button
              type="button"
              onClick={() => setTab('analytics')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${
                tab === 'analytics' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : ''
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" /> الإحصائيات والأرباح
            </button>
            <button
              type="button"
              onClick={() => setTab('invoices')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${
                tab === 'invoices' ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F]' : ''
              }`}
            >
              <Receipt className="w-3.5 h-3.5" /> سجل الفواتير ({orders.length})
            </button>
          </div>
        </div>
      </div>

      {/* Date Range Filters */}
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
        <button
          type="button"
          onClick={() => setQuickRange(0)}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#FAF6F0] dark:bg-[#1A110C] hover:bg-[#C87D2F] hover:text-white transition"
        >
          اليوم
        </button>
        <button
          type="button"
          onClick={() => setQuickRange(6)}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#FAF6F0] dark:bg-[#1A110C] hover:bg-[#C87D2F] hover:text-white transition"
        >
          آخر 7 أيام
        </button>
        <button
          type="button"
          onClick={() => setQuickRange(29)}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#FAF6F0] dark:bg-[#1A110C] hover:bg-[#C87D2F] hover:text-white transition"
        >
          آخر 30 يوماً
        </button>
        <div className="flex items-center gap-1.5 mr-auto text-xs font-bold">
          <span>من:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C]"
          />
          <span>إلى:</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C]"
          />
        </div>
      </div>

      {tab === 'analytics' && report ? (
        <div className="flex-1 overflow-y-auto space-y-4 pb-4 pl-1">
          {/* KPIs */}
          <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-[#8F4E17] dark:text-[#D3B08A]">إجمالي المبيعات</div>
              <div className="text-xl font-black mt-1 tabular-nums">{fmtMoney(report.total_sales, currency)}</div>
              <div className="text-[11px] opacity-75">{report.orders_count} فاتورة</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-300">تكلفة البضاعة (الجملة)</div>
              <div className="text-xl font-black mt-1 tabular-nums text-amber-700 dark:text-amber-300">
                {fmtMoney(report.total_cost, currency)}
              </div>
              <div className="text-[11px] opacity-75">متوسط الفاتورة: {fmtMoney(report.avg_order_value, currency)}</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <div className="text-xs font-bold text-red-600">إجمالي المصاريف</div>
              <div className="text-xl font-black mt-1 tabular-nums text-red-600">
                {fmtMoney(report.total_expenses, currency)}
              </div>
              <div className="text-[11px] opacity-75">مشتريات + مصاريف تشغيل</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-emerald-400 dark:border-emerald-700 col-span-2">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">صافي الربح للفترة المحددة</div>
              <div
                className={`text-2xl font-black mt-1 tabular-nums ${
                  report.net_profit >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600'
                }`}
              >
                {report.net_profit > 0 ? '+' : ''}
                {fmtMoney(report.net_profit, currency)}
              </div>
              <div className="text-[11px] font-bold opacity-80">هامش الربح: {report.profit_margin}%</div>
            </div>
          </div>

          {/* Daily Sales Chart + Peak Hours */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <h3 className="font-black text-sm mb-4">حركة المبيعات اليومية</h3>
              {report.daily_series.length === 0 ? (
                <div className="py-10 text-center text-xs opacity-60">لا توجد بيانات في هذه الفترة</div>
              ) : (
                <div className="space-y-2.5">
                  {report.daily_series.map((d) => (
                    <div key={d.date} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold tabular-nums">
                        <span>{d.date} ({d.orders} فاتورة)</span>
                        <span>
                          مبيعات: {fmtMoney(d.sales, currency)} • صافي:{' '}
                          <strong className={d.profit >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                            {fmtMoney(d.profit, currency)}
                          </strong>
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-[#F2E8DA] dark:bg-[#1A110C] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-[#C87D2F] to-[#E8A555]"
                          style={{ width: `${Math.max(4, Math.round((d.sales / maxDailySales) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <h3 className="font-black text-sm mb-4 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#C87D2F]" /> ساعات الذروة في الكافي
              </h3>
              {report.hourly_series.length === 0 ? (
                <div className="py-10 text-center text-xs opacity-60">لا توجد بيانات ساعات ذروة بعد</div>
              ) : (
                <div className="space-y-2">
                  {report.hourly_series.map((h) => (
                    <div key={h.hour} className="flex items-center gap-3 text-xs">
                      <span className="w-16 font-extrabold tabular-nums">
                        {String(h.hour).padStart(2, '0')}:00
                      </span>
                      <div className="flex-1 h-3 rounded-full bg-[#F2E8DA] dark:bg-[#1A110C] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${Math.max(5, Math.round((h.sales / maxHourlySales) * 100))}%` }}
                        />
                      </div>
                      <span className="w-28 text-left font-bold tabular-nums">
                        {fmtMoney(h.sales, currency)} ({h.orders})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Top Products & Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <h3 className="font-black text-sm mb-3">الأقسام الأكثر تحقيقاً للإيرادات</h3>
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[#E5D1B8] dark:border-[#3D2B20]">
                  <tr>
                    <th className="py-2">القسم</th>
                    <th className="py-2">الكمية</th>
                    <th className="py-2">الإيراد</th>
                    <th className="py-2">الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {report.categories.map((c) => (
                    <tr key={c.category_id}>
                      <td className="py-2 font-bold">{c.category_name}</td>
                      <td className="py-2 tabular-nums">{c.qty}</td>
                      <td className="py-2 font-bold tabular-nums">{fmtMoney(c.revenue, currency)}</td>
                      <td className="py-2 font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {fmtMoney(c.profit, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
              <h3 className="font-black text-sm mb-3">أكثر الأصناف مبيعاً</h3>
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[#E5D1B8] dark:border-[#3D2B20]">
                  <tr>
                    <th className="py-2">الصنف</th>
                    <th className="py-2">الكمية</th>
                    <th className="py-2">المبيعات</th>
                    <th className="py-2">الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                  {report.top_products.map((p) => (
                    <tr key={p.product_id}>
                      <td className="py-2 font-bold">{p.product_name}</td>
                      <td className="py-2 font-black tabular-nums">{p.qty}</td>
                      <td className="py-2 font-bold tabular-nums">{fmtMoney(p.revenue, currency)}</td>
                      <td className="py-2 font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {fmtMoney(p.profit, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-3 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadData()}
                placeholder="بحث برقم الفاتورة أو اسم الزبون..."
                className="w-full pr-10 pl-4 py-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-sm"
              />
            </div>
            <select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-xs font-bold"
            >
              <option value="all">جميع الموظفين</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.role === 'admin' ? '👑 ' : '👤 '}
                  {w.name}
                </option>
              ))}
            </select>
            <select
              value={payFilter}
              onChange={(e) => setPayFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-xs font-bold"
            >
              <option value="all">جميع طرق الدفع</option>
              <option value="cash">كاش</option>
              <option value="card">بطاقة / مصرفي</option>
              <option value="credit">على الحساب</option>
            </select>
            <button
              type="button"
              onClick={loadData}
              className="px-4 py-2 rounded-xl bg-[#2D1D14] text-white text-xs font-bold"
            >
              بحث
            </button>
          </div>

          <div className="flex-1 overflow-auto rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 bg-[#2D1D14] text-white text-xs">
                <tr>
                  <th className="py-3 px-4">الفاتورة</th>
                  <th className="py-3 px-3">التاريخ</th>
                  <th className="py-3 px-3">البائع</th>
                  <th className="py-3 px-3">الأصناف</th>
                  <th className="py-3 px-3">الدفع</th>
                  <th className="py-3 px-3">الإجمالي</th>
                  <th className="py-3 px-3">الربح</th>
                  <th className="py-3 px-3">الحالة</th>
                  <th className="py-3 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A] text-xs">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center opacity-60 font-bold text-sm">
                      لا توجد فواتير مطابقة
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr
                      key={o.id}
                      className={`hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16] ${
                        o.status === 'voided' ? 'opacity-55 line-through' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-black text-sm">{o.invoice_no}</div>
                        <div className="opacity-75">
                          {o.order_type === 'dine_in' && o.table_no ? `طاولة ${o.table_no}` : 'سفري'}
                          {o.customer_name ? ` • ${o.customer_name}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">{fmtDateTime(o.created_at)}</td>
                      <td className="py-2.5 px-3 font-extrabold">{o.cashier_name}</td>
                      <td className="py-2.5 px-3 max-w-[240px]">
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
                      <td className="py-2.5 px-3 font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {fmtMoney(o.profit, currency)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${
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
                                ? 'مسترجع'
                                : 'ملغاة'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => api.printReceipt(o.id)}
                            className="p-1.5 rounded-lg bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-[#C87D2F] hover:text-white transition"
                            title="إعادة طباعة الفاتورة"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {(o.status === 'completed' || o.status === 'partially_returned') && (
                            <button
                              type="button"
                              onClick={() => onOpenReturn(o.id)}
                              className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 hover:bg-amber-600 hover:text-white transition"
                              title="استرجاع أصناف من الفاتورة"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                          {o.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleVoidOrder(o)}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 hover:bg-red-600 hover:text-white transition"
                              title="إلغاء كامل الفاتورة"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

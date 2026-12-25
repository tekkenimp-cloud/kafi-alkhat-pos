import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  RotateCcw,
  Search,
  Plus,
  Minus,
  Printer,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { Order } from '../types/pos';
import { fmtDateTime, fmtMoney, paymentLabel } from '../lib/format';
import { api } from '../lib/api';

interface ReturnModalProps {
  open: boolean;
  initialOrderId?: number | null;
  currency: string;
  onClose: () => void;
  onCompleted: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const QUICK_REASONS = ['طلب الزبون', 'تغيير الصنف', 'خطأ من الكاشير', 'الصنف غير متوفر'];

interface ReturnableItem {
  id: number;
  product_name: string;
  qty: number;
  returned_qty?: number;
  remaining_qty?: number;
  unit_price: number;
}

export const ReturnModal: React.FC<ReturnModalProps> = ({
  open,
  initialOrderId,
  currency,
  onClose,
  onCompleted,
  onToast,
}) => {
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [qtyMap, setQtyMap] = useState<Record<number, number>>({});
  const [reason, setReason] = useState('طلب الزبون');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectOrderObj = (ord: Order) => {
    setSelectedOrder(ord);
    setError('');
    const init: Record<number, number> = {};
    for (const item of (ord.items || []) as ReturnableItem[]) {
      const rem = item.remaining_qty ?? item.qty;
      init[item.id] = rem;
    }
    setQtyMap(init);
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setReason('طلب الزبون');
    setSearch('');
    setLoading(true);
    (async () => {
      try {
        if (initialOrderId) {
          const ord = await api.getOrder(initialOrderId);
          if (ord) {
            selectOrderObj(ord);
            setRecentOrders([ord]);
          }
        } else {
          setSelectedOrder(null);
          const list = await api.listOrders({ limit: 80 });
          const refundable = list.filter((o) => o.status === 'completed' || o.status === 'partially_returned');
          setRecentOrders(refundable);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'تعذر تحميل الفواتير');
      } finally {
        setLoading(false);
      }
    })();
  }, [open, initialOrderId]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recentOrders;
    return recentOrders.filter((o) => {
      const inNo = o.invoice_no.toLowerCase().includes(q);
      const inCust = (o.customer_name || '').toLowerCase().includes(q);
      const inItems = (o.items || []).some((i) => i.product_name.toLowerCase().includes(q));
      return inNo || inCust || inItems;
    });
  }, [recentOrders, search]);

  const estimatedRefund = useMemo(() => {
    if (!selectedOrder) return 0;
    const ratio = selectedOrder.subtotal > 0 ? selectedOrder.total / selectedOrder.subtotal : 1;
    const items = (selectedOrder.items || []) as ReturnableItem[];
    let sum = 0;
    let allSelected = true;
    for (const it of items) {
      const rem = it.remaining_qty ?? it.qty;
      const chosen = qtyMap[it.id] || 0;
      if (rem - chosen > 0.001) allSelected = false;
      sum += chosen * it.unit_price * ratio;
    }
    const maxRem = Math.max(0, selectedOrder.total - (selectedOrder.returned_total || 0));
    return Math.round((allSelected ? maxRem : Math.min(maxRem, sum)) * 100) / 100;
  }, [selectedOrder, qtyMap]);

  if (!open) return null;

  const setItemQty = (itemId: number, maxQty: number, next: number) => {
    const clamped = Math.max(0, Math.min(maxQty, next));
    setQtyMap((prev) => ({ ...prev, [itemId]: clamped }));
  };

  const selectAllItems = () => {
    if (!selectedOrder) return;
    const next: Record<number, number> = {};
    for (const it of (selectedOrder.items || []) as ReturnableItem[]) {
      next[it.id] = it.remaining_qty ?? it.qty;
    }
    setQtyMap(next);
  };

  const clearAllItems = () => {
    if (!selectedOrder) return;
    const next: Record<number, number> = {};
    for (const it of (selectedOrder.items || []) as ReturnableItem[]) {
      next[it.id] = 0;
    }
    setQtyMap(next);
  };

  const handleConfirmReturn = async (andPrint: boolean) => {
    if (!selectedOrder) return;
    const payloadItems = Object.entries(qtyMap)
      .filter(([, q]) => Number(q) > 0)
      .map(([id, qty]) => ({ order_item_id: Number(id), qty: Number(qty) }));

    if (payloadItems.length === 0) {
      setError('حدد صنفاً واحداً على الأقل بكمية أكبر من صفر للاسترجاع');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const ret = await api.createReturn({
        order_id: selectedOrder.id,
        reason: reason.trim() || 'طلب الزبون',
        items: payloadItems,
      });
      await onCompleted();
      if (andPrint) {
        try {
          await api.printReturnReceipt(ret.id);
        } catch {
          // non-fatal
        }
      }
      onToast(`تم الاسترجاع بنجاح (${ret.return_no}) بقيمة ${fmtMoney(ret.total_refund, currency)}`, 'success');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ الاسترجاع');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-l from-red-800 to-[#2D1D14] text-white">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="w-6 h-6 text-amber-300" />
            <div>
              <h2 className="text-lg font-black">استرجاع مبيعات / فاتورة</h2>
              <p className="text-xs text-amber-100/85">
                اختر الفاتورة وحدد الأصناف المراد استرجاعها (جزئي أو كامل الفاتورة)
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-extrabold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm font-bold opacity-70">جاري تحميل الفواتير...</div>
          ) : !selectedOrder ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ابحث برقم الفاتورة أو اسم الصنف أو الزبون..."
                  autoFocus
                  className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-semibold"
                />
              </div>

              {filteredOrders.length === 0 ? (
                <div className="py-12 text-center rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-dashed border-[#D3B08A]">
                  <div className="font-extrabold text-sm">لا توجد فواتير متاحة للاسترجاع حالياً</div>
                </div>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pl-1">
                  {filteredOrders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => selectOrderObj(o)}
                      className="w-full text-right p-3.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] hover:bg-amber-50 dark:hover:bg-[#2E2017] border border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F] transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm">{o.invoice_no}</span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-[#2D1D14] border border-[#E5D1B8] dark:border-[#3D2B20]">
                            {paymentLabel(o.payment_method)}
                          </span>
                          {o.status === 'partially_returned' && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                              مسترجع جزئياً
                            </span>
                          )}
                        </div>
                        <div className="text-xs opacity-75 mt-1 truncate">
                          {(o.items || []).map((i) => `${i.product_name} ×${i.qty}`).join('، ')}
                        </div>
                        <div className="text-[11px] opacity-60 mt-0.5 tabular-nums">
                          {fmtDateTime(o.created_at)} • {o.cashier_name}
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="font-black text-base text-[#B06620] dark:text-[#F4B860] tabular-nums">
                          {fmtMoney(o.total, currency)}
                        </div>
                        <div className="text-[11px] font-bold text-red-600 mt-0.5">اختيار ←</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Selected Invoice Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#E5D1B8] dark:border-[#3D2B20]">
                <div>
                  <div className="font-black text-sm">
                    فاتورة {selectedOrder.invoice_no} • {paymentLabel(selectedOrder.payment_method)}
                  </div>
                  <div className="text-xs opacity-75 tabular-nums">
                    {fmtDateTime(selectedOrder.created_at)} • البائع: {selectedOrder.cashier_name}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAllItems}
                    className="px-3 py-1.5 rounded-lg text-xs font-extrabold bg-red-600 text-white hover:bg-red-700"
                  >
                    استرجاع الكل
                  </button>
                  <button
                    type="button"
                    onClick={clearAllItems}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-[#2D1D14] border border-[#D3B08A]"
                  >
                    تصفير
                  </button>
                  {!initialOrderId && (
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-[#2D1D14] border border-[#D3B08A]"
                    >
                      تغيير الفاتورة
                    </button>
                  )}
                </div>
              </div>

              {/* Items with Return Qty Steppers */}
              <div className="space-y-2">
                {((selectedOrder.items || []) as ReturnableItem[]).map((it) => {
                  const rem = it.remaining_qty ?? it.qty;
                  const chosen = qtyMap[it.id] || 0;
                  return (
                    <div
                      key={it.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        chosen > 0
                          ? 'bg-red-50/70 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                          : 'bg-[#FAF6F0] dark:bg-[#1A110C] border-[#E5D1B8] dark:border-[#3D2B20]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm">{it.product_name}</div>
                        <div className="text-xs opacity-75 tabular-nums">
                          السعر: {fmtMoney(it.unit_price, currency)} • المباع: {it.qty}
                          {(it.returned_qty || 0) > 0 && ` • مسترجع سابقاً: ${it.returned_qty}`}
                        </div>
                      </div>

                      {rem <= 0 ? (
                        <span className="text-xs font-bold text-red-600">مسترجع بالكامل</span>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-bold opacity-70">كمية الاسترجاع:</span>
                          <button
                            type="button"
                            onClick={() => setItemQty(it.id, rem, chosen - 1)}
                            className="w-8 h-8 rounded-lg bg-white dark:bg-[#2D1D14] border border-[#D3B08A] flex items-center justify-center"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-8 text-center font-black text-base tabular-nums">{chosen}</span>
                          <button
                            type="button"
                            onClick={() => setItemQty(it.id, rem, chosen + 1)}
                            className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Reason Chips & Input */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold">سبب الاسترجاع:</label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REASONS.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => setReason(qr)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                        reason === qr
                          ? 'bg-[#2D1D14] text-white border-[#2D1D14] dark:bg-[#C87D2F]'
                          : 'bg-[#FAF6F0] dark:bg-[#1A110C] border-[#D3B08A]'
                      }`}
                    >
                      {qr}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="اكتب سبب الاسترجاع..."
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-xs font-semibold"
                />
              </div>

              {/* Refund Total Box */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-red-700 text-white">
                <div>
                  <div className="text-xs opacity-85">المبلغ الذي سيُرد للزبون</div>
                  <div className="text-[11px] opacity-75">
                    سيُخصم تلقائياً من مبيعات اليوم و{selectedOrder.payment_method === 'credit' ? 'رصيد دين الزبون' : 'الدرج'}
                  </div>
                </div>
                <div className="text-2xl font-black tabular-nums">{fmtMoney(estimatedRefund, currency)}</div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={submitting || estimatedRefund <= 0}
                  onClick={() => handleConfirmReturn(true)}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm shadow-lg transition disabled:opacity-45"
                >
                  <Printer className="w-4 h-4" />
                  <span>تأكيد الاسترجاع وطباعة</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || estimatedRefund <= 0}
                  onClick={() => handleConfirmReturn(false)}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl bg-[#2D1D14] hover:bg-[#3F281C] dark:bg-[#C87D2F] text-white font-black text-sm shadow-lg transition disabled:opacity-45"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تأكيد الاسترجاع فقط</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

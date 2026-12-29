import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  PauseCircle,
  UtensilsCrossed,
  ShoppingBag,
  CreditCard,
  Banknote,
  BookUser,
  Percent,
  MessageSquare,
  ChefHat,
  Calculator,
  UserPlus,
  AlertTriangle,
  Sparkles,
  LogOut,
  UserCheck,
  RotateCcw,
  Activity,
} from 'lucide-react';
import type {
  AppSettings,
  CartItemInput,
  Category,
  Customer,
  DiscountType,
  HeldOrder,
  Order,
  OrderType,
  PaymentMethod,
  Product,
  UserPermissions,
} from '../types/pos';
import { fmtMoney, fmtPriceShort } from '../lib/format';
import { api } from '../lib/api';

interface PosPageProps {
  categories: Category[];
  products: Product[];
  customers: Customer[];
  heldOrders: HeldOrder[];
  settings: AppSettings;
  cashierName: string;
  cashierPhone: string;
  isAdmin: boolean;
  permissions: UserPermissions;
  onLogout: () => void;
  onOpenReturn: () => void;
  onGoToMovement: () => void;
  onOpenNewProduct: (defaultCategoryId?: string) => void;
  onGoToClosing: () => void;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const QUICK_NOTES = [
  'بدون سكر',
  'سكر قليل',
  'سكر وسط',
  'سكر زيادة',
  'حليب قليل',
  'بدون ثلج',
  'حار / هريسة',
  'بدون بصل',
  'سفري',
];

const QUICK_CASH_BILLS = [5, 10, 20, 50, 100];

export const PosPage: React.FC<PosPageProps> = ({
  categories,
  products,
  customers,
  heldOrders,
  settings,
  cashierName,
  cashierPhone,
  isAdmin,
  permissions,
  onLogout,
  onOpenReturn,
  onGoToMovement,
  onOpenNewProduct,
  onGoToClosing,
  onDataChanged,
  onToast,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItemInput[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('takeaway');
  const [tableNo, setTableNo] = useState<number | null>(null);
  const [activeHeldId, setActiveHeldId] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState('');
  const [editingNoteIdx, setEditingNoteIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);

  // Quick add customer inline modal for credit sales
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const searchRef = useRef<HTMLInputElement>(null);
  const currency = settings.currency || 'د.ل';

  const categoryColorMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) m.set(c.id, c.color || '#B45309');
    return m;
  }, [categories]);

  const occupiedTables = useMemo(() => {
    const map = new Map<number, HeldOrder>();
    for (const h of heldOrders) {
      if (h.order_type === 'dine_in' && h.table_no) {
        map.set(h.table_no, h);
      }
    }
    return map;
  }, [heldOrders]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.available) return false;
      if (selectedCategory !== 'all' && p.category_id !== selectedCategory) return false;
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchBarcode = (p.barcode || '').toLowerCase().includes(q);
        const matchCat = (p.category_name || '').toLowerCase().includes(q);
        return matchName || matchBarcode || matchCat;
      }
      return true;
    });
  }, [products, selectedCategory, search]);

  const cartQtyMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const item of cart) {
      m.set(item.product_id, (m.get(item.product_id) || 0) + item.qty);
    }
    return m;
  }, [cart]);

  const subtotal = useMemo(
    () => Math.round(cart.reduce((sum, i) => sum + i.unit_price * i.qty, 0) * 100) / 100,
    [cart]
  );

  const numDiscount = Math.max(0, Number(discountValue || 0));
  const discountAmount = useMemo(() => {
    if (numDiscount <= 0) return 0;
    const raw =
      discountType === 'percent'
        ? (subtotal * Math.min(100, numDiscount)) / 100
        : numDiscount;
    return Math.round(Math.min(subtotal, raw) * 100) / 100;
  }, [subtotal, discountType, numDiscount]);

  const grandTotal = useMemo(
    () => Math.round(Math.max(0, subtotal - discountAmount) * 100) / 100,
    [subtotal, discountAmount]
  );

  const paidNum = amountPaid === '' ? grandTotal : Number(amountPaid || 0);
  const changeDue = paymentMethod === 'cash' ? Math.max(0, Math.round((paidNum - grandTotal) * 100) / 100) : 0;

  const addToCart = (product: Product) => {
    if (product.track_stock && product.stock_qty <= 0) {
      onToast(`نفذت كمية "${product.name}" من المخزون`, 'error');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product_id === product.id && !i.notes);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          category_id: product.category_id,
          category_name: product.category_name || '',
          qty: 1,
          unit_price: product.price,
          unit_cost: product.cost_price,
          notes: '',
        },
      ];
    });
  };

  const updateCartQty = (idx: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      const newQty = next[idx].qty + delta;
      if (newQty <= 0) {
        next.splice(idx, 1);
      } else {
        next[idx] = { ...next[idx], qty: newQty };
      }
      return next;
    });
  };

  const removeCartItem = (idx: number) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
    if (editingNoteIdx === idx) setEditingNoteIdx(null);
  };

  const updateItemNote = (idx: number, note: string) => {
    setCart((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], notes: note };
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    setActiveHeldId(null);
    setTableNo(null);
    setOrderType('takeaway');
    setCustomerId(null);
    setPaymentMethod('cash');
    setAmountPaid('');
    setDiscountValue('');
    setOrderNotes('');
    setEditingNoteIdx(null);
  };

  const loadHeldOrder = (held: HeldOrder) => {
    setCart(held.items || []);
    setOrderType(held.order_type);
    setTableNo(held.table_no);
    setActiveHeldId(held.id);
    setCustomerId(held.customer_id);
    setDiscountType(held.discount_type || 'fixed');
    setDiscountValue(held.discount_value ? String(held.discount_value) : '');
    setOrderNotes(held.notes || '');
    onToast(`تم فتح ${held.label}`, 'info');
  };

  const handleHoldOrder = async () => {
    if (cart.length === 0) {
      onToast('السلة فارغة — أضف أصنافاً لتعليق الطلب', 'error');
      return;
    }
    const label =
      orderType === 'dine_in' && tableNo
        ? `طاولة ${tableNo}`
        : `طلب معلق #${heldOrders.length + 1}`;
    try {
      await api.saveHeldOrder({
        id: activeHeldId ?? undefined,
        label,
        order_type: orderType,
        table_no: orderType === 'dine_in' ? tableNo : null,
        customer_id: customerId,
        discount_type: discountType,
        discount_value: numDiscount,
        notes: orderNotes,
        items: cart,
      });
      await onDataChanged();
      onToast(`تم حفظ "${label}" في الطلبات المعلقة`, 'success');
      clearCart();
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تعليق الطلب', 'error');
    }
  };

  const handlePrintKitchen = async () => {
    if (cart.length === 0) {
      onToast('السلة فارغة', 'error');
      return;
    }
    try {
      await api.printKitchenTicket({
        invoice_no: activeHeldId ? `معلق-${activeHeldId}` : 'تحضير فوري',
        order_type: orderType,
        table_no: tableNo,
        created_at: new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' }),
        notes: orderNotes,
        items: cart,
      });
      onToast('تم إرسال تذكرة التحضير للطباعة', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر طباعة تذكرة التحضير', 'error');
    }
  };

  const handleCheckout = async (shouldPrint: boolean) => {
    if (cart.length === 0) {
      onToast('أضف أصنافاً للسلة أولاً', 'error');
      return;
    }
    if (paymentMethod === 'credit' && !customerId) {
      onToast('يرجى اختيار الزبون عند البيع على الحساب (آجل)', 'error');
      return;
    }
    if (paymentMethod === 'cash' && amountPaid !== '' && paidNum < grandTotal) {
      onToast(`المبلغ المدفوع أقل من الإجمالي (${fmtMoney(grandTotal, currency)})`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createOrder({
        order_type: orderType,
        table_no: orderType === 'dine_in' ? tableNo : null,
        customer_id: customerId,
        discount_type: discountType,
        discount_value: numDiscount,
        payment_method: paymentMethod,
        amount_paid: paymentMethod === 'cash' ? (amountPaid === '' ? grandTotal : paidNum) : grandTotal,
        notes: orderNotes,
        cashier_name: cashierName,
        held_order_id: activeHeldId,
        items: cart,
      });

      setLastOrder(created);
      await onDataChanged();

      let printErrorMsg = '';
      if (shouldPrint || settings.auto_print_receipt) {
        try {
          await api.printReceipt(created.id);
        } catch (printErr: unknown) {
          printErrorMsg = printErr instanceof Error ? printErr.message : 'تعذرت الطباعة';
        }
      }
      if (settings.auto_print_kitchen) {
        try {
          await api.printKitchenTicket(created as unknown as Record<string, unknown>);
        } catch {
          // Non-fatal
        }
      }

      const changeMsg =
        created.payment_method === 'cash' && created.change_amount > 0
          ? ` — الباقي: ${fmtMoney(created.change_amount, currency)}`
          : '';
      if (printErrorMsg) {
        onToast(`تم حفظ الفاتورة ${created.invoice_no} لكن تعذرت الطباعة: ${printErrorMsg}`, 'error');
      } else {
        onToast(`تم إصدار الفاتورة ${created.invoice_no} (${fmtMoney(created.total, currency)})${changeMsg}`, 'success');
      }
      clearCart();
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'حدث خطأ أثناء إتمام البيع', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const saved = await api.saveCustomer({ name: newCustName.trim(), phone: newCustPhone.trim() });
      await onDataChanged();
      setCustomerId(saved.id);
      setNewCustName('');
      setNewCustPhone('');
      setShowQuickCustomer(false);
      onToast(`تمت إضافة الزبون "${saved.name}"`, 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة الزبون', 'error');
    }
  };

  // Keyboard shortcuts for fast café cashier operation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        handleCheckout(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        handleCheckout(false);
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleHoldOrder();
      } else if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);
  const tableNumbers = Array.from({ length: Math.max(1, settings.tables_count || 12) }, (_, i) => i + 1);

  return (
    <div className="h-full flex flex-col lg:flex-row gap-4 overflow-hidden">
      {/* RIGHT MAIN AREA: Search, Categories, Held Orders & Menu Grid */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Action & Search Bar */}
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17] dark:text-[#D3B08A]" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن صنف... (مكياطة، قلايا، مانجا، ريدبول...)"
              className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#C87D2F] shadow-sm"
            />
          </div>

          {permissions.can_refund && (
            <button
              type="button"
              onClick={onOpenReturn}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm shadow-sm transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>استرجاع</span>
            </button>
          )}

          {permissions.can_view_movement && !isAdmin && (
            <button
              type="button"
              onClick={onGoToMovement}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#2D1D14] hover:bg-[#3F281C] dark:bg-[#C87D2F] text-white font-extrabold text-sm shadow-sm transition"
            >
              <Activity className="w-4 h-4" />
              <span>الحركة</span>
            </button>
          )}

          {permissions.can_view_products && (
            <button
              type="button"
              onClick={() => onOpenNewProduct(selectedCategory !== 'all' ? selectedCategory : undefined)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2D1D14] hover:bg-[#3F281C] dark:bg-[#C87D2F] dark:hover:bg-[#B06620] text-white font-bold text-sm shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة منتج جديد</span>
            </button>
          )}

          {permissions.can_view_closing && (
            <button
              type="button"
              onClick={onGoToClosing}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#C87D2F] to-[#A45C17] hover:from-[#B06620] hover:to-[#8F4E17] text-white font-extrabold text-sm shadow-md shadow-[#C87D2F]/25 transition"
            >
              <Calculator className="w-4 h-4" />
              <span>تقفيلة اليوم</span>
            </button>
          )}

          {!isAdmin && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-xs font-extrabold">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span>{cashierName}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (cart.length > 0 && !window.confirm('يوجد أصناف في السلة لم تُبع بعد — هل تريد إنهاء التوكة وتفريغ السلة؟')) {
                    return;
                  }
                  onLogout();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs shadow transition"
              >
                <LogOut className="w-4 h-4" />
                <span>إنهاء التوكة</span>
              </button>
            </div>
          )}
        </div>

        {/* Held Orders / Open Tables Strip */}
        {heldOrders.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-2">
            <span className="text-xs font-extrabold text-[#8F4E17] dark:text-[#D3B08A] shrink-0">
              طلبات وطاولات مفتوحة:
            </span>
            {heldOrders.map((h) => {
              const sum = (h.items || []).reduce((s, i) => s + i.unit_price * i.qty, 0);
              const isSelected = activeHeldId === h.id;
              return (
                <div
                  key={h.id}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#C87D2F] text-white border-[#C87D2F] shadow'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100'
                  }`}
                >
                  <button type="button" onClick={() => loadHeldOrder(h)} className="flex items-center gap-1.5">
                    <span>{h.order_type === 'dine_in' ? '🪑' : '⏸'}</span>
                    <span>{h.label}</span>
                    <span className="opacity-85 tabular-nums">({fmtPriceShort(sum, currency)})</span>
                  </button>
                  <button
                    type="button"
                    title="حذف الطلب المعلق"
                    onClick={async () => {
                      await api.deleteHeldOrder(h.id);
                      if (activeHeldId === h.id) clearCart();
                      await onDataChanged();
                    }}
                    className="mr-1 opacity-70 hover:opacity-100"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2.5 mb-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition flex items-center gap-1.5 border ${
              selectedCategory === 'all'
                ? 'bg-[#2D1D14] text-white border-[#2D1D14] dark:bg-[#C87D2F] dark:border-[#C87D2F] shadow'
                : 'bg-white dark:bg-[#231812] text-[#2D1D14] dark:text-[#F2E8DA] border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F]'
            }`}
          >
            <span>📋</span>
            <span>الكل</span>
            <span className="px-1.5 py-0.5 rounded-md text-[11px] bg-black/10 dark:bg-white/10 tabular-nums">
              {products.filter((p) => p.available).length}
            </span>
          </button>

          {categories.map((cat) => {
            const count = products.filter((p) => p.available && p.category_id === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition flex items-center gap-1.5 border ${
                  active
                    ? 'text-white shadow'
                    : 'bg-white dark:bg-[#231812] text-[#2D1D14] dark:text-[#F2E8DA] border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F]'
                }`}
                style={active ? { backgroundColor: cat.color || '#C87D2F', borderColor: cat.color || '#C87D2F' } : undefined}
              >
                <span>{cat.icon}</span>
                <span>{cat.name}</span>
                <span className="px-1.5 py-0.5 rounded-md text-[11px] bg-black/10 dark:bg-white/10 tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Products Grid */}
        <div className="flex-1 overflow-y-auto pl-1">
          {filteredProducts.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-8 rounded-2xl bg-white/75 dark:bg-[#231812]/70 border-2 border-dashed border-[#D3B08A] dark:border-[#3D2B20]">
              <div className="text-5xl mb-3">{activeCategoryObj?.icon || '☕'}</div>
              <h3 className="text-lg font-extrabold text-[#2D1D14] dark:text-[#FAF6F0] mb-1">
                {search
                  ? `لا توجد نتائج لـ "${search}"`
                  : activeCategoryObj
                    ? `قسم "${activeCategoryObj.name}" جاهز لإضافة منتجاتك`
                    : 'لا توجد منتجات حالياً'}
              </h3>
              <p className="text-sm text-[#5C3418] dark:text-[#D3B08A] mb-4 max-w-md">
                {permissions.can_view_products
                  ? 'يمكنك إضافة أي منتج جديد مع سعر البيع وسعر الجملة ليظهر فوراً على شاشة الكاشير.'
                  : 'لا توجد منتجات مضافة في هذا القسم حالياً.'}
              </p>
              {permissions.can_view_products && (
                <button
                  type="button"
                  onClick={() => onOpenNewProduct(selectedCategory !== 'all' ? selectedCategory : undefined)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-extrabold text-sm shadow-lg transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {activeCategoryObj ? `إضافة أول منتج في ${activeCategoryObj.name}` : 'إضافة منتج جديد'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 pb-4">
              {filteredProducts.map((product) => {
                const qtyInCart = cartQtyMap.get(product.id) || 0;
                const accent = categoryColorMap.get(product.category_id) || '#C87D2F';
                const lowStock = product.track_stock && product.stock_qty <= product.low_stock_threshold;
                const outOfStock = product.track_stock && product.stock_qty <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addToCart(product)}
                    disabled={outOfStock}
                    className={`group relative text-right rounded-2xl bg-white dark:bg-[#231812] border transition-all duration-150 overflow-hidden shadow-sm hover:shadow-md active:scale-[0.98] flex flex-col justify-between p-3.5 min-h-[124px] ${
                      qtyInCart > 0
                        ? 'border-[#C87D2F] ring-2 ring-[#C87D2F]/25'
                        : 'border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F]'
                    } ${outOfStock ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {/* Top color accent line */}
                    <div
                      className="absolute top-0 inset-x-0 h-1.5"
                      style={{ backgroundColor: accent }}
                    />

                    {/* Cart qty badge */}
                    {qtyInCart > 0 && (
                      <span className="absolute top-2.5 left-2.5 min-w-[26px] h-[26px] px-1.5 rounded-full bg-[#C87D2F] text-white text-xs font-black flex items-center justify-center shadow tabular-nums">
                        {qtyInCart}
                      </span>
                    )}

                    <div className="flex items-start gap-2 mt-1">
                      <span className="text-2xl leading-none select-none">{product.icon || '☕'}</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-[15px] leading-snug text-[#1C130E] dark:text-[#FAF6F0] line-clamp-2">
                          {product.name}
                        </div>
                        <div className="text-[11px] font-semibold text-[#8F4E17]/80 dark:text-[#D3B08A]/75 mt-0.5 truncate">
                          {product.category_name}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-end justify-between mt-3 pt-2 border-t border-[#F2E8DA] dark:border-[#34241A]">
                      <div className="font-black text-lg text-[#B06620] dark:text-[#E8A555] tabular-nums">
                        {fmtPriceShort(product.price, currency)}
                      </div>
                      {lowStock && (
                        <span className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300">
                          <AlertTriangle className="w-3 h-3" />
                          {outOfStock ? 'نفذ' : `بقي ${product.stock_qty}`}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* LEFT CHECKOUT / CART PANEL */}
      <div className="w-full lg:w-[400px] xl:w-[430px] shrink-0 flex flex-col rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] shadow-lg overflow-hidden">
        {/* Order Type Header */}
        <div className="p-3.5 bg-[#2D1D14] text-white space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#E8A555]" />
              <span className="font-extrabold text-sm">الفاتورة الحالية</span>
              {cart.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#C87D2F] tabular-nums">
                  {cart.reduce((s, i) => s + i.qty, 0)} أصناف
                </span>
              )}
            </div>
            {lastOrder && (
              <button
                type="button"
                onClick={() => api.printReceipt(lastOrder.id)}
                className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition"
                title="إعادة طباعة آخر فاتورة"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>آخر فاتورة</span>
              </button>
            )}
          </div>

          {/* Takeaway vs Dine-in Toggle */}
          <div className="grid grid-cols-2 gap-1.5 bg-black/25 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setOrderType('takeaway');
                setTableNo(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                orderType === 'takeaway' ? 'bg-[#C87D2F] text-white shadow' : 'text-[#E5D1B8] hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>سفري (تيك أواي)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderType('dine_in');
                if (!tableNo) setTableNo(1);
              }}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                orderType === 'dine_in' ? 'bg-[#C87D2F] text-white shadow' : 'text-[#E5D1B8] hover:text-white'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>طاولة في الكافي</span>
            </button>
          </div>

          {/* Table Selector when Dine-in */}
          {orderType === 'dine_in' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5 pb-1">
              {tableNumbers.map((num) => {
                const occ = occupiedTables.get(num);
                const selected = tableNo === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      if (occ && occ.id !== activeHeldId) {
                        loadHeldOrder(occ);
                      } else {
                        setTableNo(num);
                      }
                    }}
                    className={`min-w-[40px] h-8 px-2 rounded-lg text-xs font-extrabold shrink-0 transition relative ${
                      selected
                        ? 'bg-[#E8A555] text-[#1C130E] shadow'
                        : occ
                          ? 'bg-amber-600/80 text-white border border-amber-300'
                          : 'bg-white/10 text-[#E5D1B8] hover:bg-white/20'
                    }`}
                  >
                    {num}
                    {occ && <span className="block w-1.5 h-1.5 rounded-full bg-emerald-300 absolute top-1 left-1" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[140px]">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 text-[#8F4E17]/70 dark:text-[#D3B08A]/60">
              <div className="text-4xl mb-2">☕</div>
              <div className="font-bold text-sm">اضغط على أي صنف لإضافته للفاتورة</div>
              <div className="text-xs mt-1 opacity-75">اختصارات سريعة: F9 إتمام وطباعة • F8 إتمام سريع • F4 تعليق</div>
            </div>
          ) : (
            cart.map((item, idx) => (
              <div
                key={`${item.product_id}-${idx}`}
                className="p-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#E5D1B8] dark:border-[#34241A]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-sm text-[#1C130E] dark:text-[#FAF6F0] truncate">
                      {item.product_name}
                    </div>
                    <div className="text-[11px] font-semibold text-[#8F4E17] dark:text-[#D3B08A] tabular-nums">
                      {fmtPriceShort(item.unit_price, currency)} × {item.qty}
                    </div>
                  </div>

                  {/* Qty Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCartQty(idx, -1)}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-[#2D1D14] border border-[#D3B08A] dark:border-[#4A3528] flex items-center justify-center hover:bg-red-50 hover:border-red-300 transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-black text-sm tabular-nums">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(idx, 1)}
                      className="w-7 h-7 rounded-lg bg-[#C87D2F] text-white flex items-center justify-center hover:bg-[#B06620] transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-left min-w-[64px]">
                    <div className="font-black text-sm text-[#1C130E] dark:text-white tabular-nums">
                      {fmtPriceShort(item.unit_price * item.qty, currency)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="ملاحظة للباريستا / المطبخ"
                      onClick={() => setEditingNoteIdx(editingNoteIdx === idx ? null : idx)}
                      className={`p-1.5 rounded-lg transition ${
                        item.notes
                          ? 'bg-[#C87D2F]/20 text-[#B06620]'
                          : 'text-[#8F4E17]/60 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="إزالة"
                      onClick={() => removeCartItem(idx)}
                      className="p-1.5 rounded-lg text-red-500/75 hover:bg-red-50 dark:hover:bg-red-950/50 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {item.notes && editingNoteIdx !== idx && (
                  <div className="mt-1.5 text-[11px] font-bold text-[#B06620] dark:text-[#E8A555] bg-[#C87D2F]/10 px-2 py-0.5 rounded-md inline-block">
                    ملاحظة: {item.notes}
                  </div>
                )}

                {editingNoteIdx === idx && (
                  <div className="mt-2 pt-2 border-t border-[#E5D1B8] dark:border-[#34241A] space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {QUICK_NOTES.map((qn) => (
                        <button
                          key={qn}
                          type="button"
                          onClick={() => {
                            const cur = item.notes || '';
                            const next = cur ? (cur.includes(qn) ? cur : `${cur}، ${qn}`) : qn;
                            updateItemNote(idx, next);
                          }}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-[#2D1D14] border border-[#D3B08A] dark:border-[#4A3528] hover:border-[#C87D2F]"
                        >
                          + {qn}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={item.notes || ''}
                      onChange={(e) => updateItemNote(idx, e.target.value)}
                      placeholder="اكتب ملاحظة خاصة للتحضير..."
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
                    />
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Discount, Payment & Totals Footer */}
        <div className="p-3.5 border-t border-[#E5D1B8] dark:border-[#3D2B20] bg-[#FAF6F0]/80 dark:bg-[#1A110C]/80 space-y-3">
          {/* Discount Row */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-xs font-bold text-[#5C3418] dark:text-[#D3B08A] shrink-0">
              <Percent className="w-3.5 h-3.5" />
              <span>خصم:</span>
            </div>
            <input
              type="number"
              min="0"
              step="0.5"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder="0"
              className="w-24 px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
            />
            <div className="flex rounded-lg overflow-hidden border border-[#D3B08A] dark:border-[#4A3528] text-xs font-bold">
              <button
                type="button"
                onClick={() => setDiscountType('fixed')}
                className={`px-2 py-1 ${discountType === 'fixed' ? 'bg-[#2D1D14] text-white' : 'bg-white dark:bg-[#231812]'}`}
              >
                {currency}
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('percent')}
                className={`px-2 py-1 ${discountType === 'percent' ? 'bg-[#2D1D14] text-white' : 'bg-white dark:bg-[#231812]'}`}
              >
                %
              </button>
            </div>
            <input
              type="text"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="ملاحظة الفاتورة..."
              className="flex-1 px-2.5 py-1 rounded-lg text-xs bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
            />
          </div>

          {/* Payment Method Selector */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-extrabold border transition ${
                paymentMethod === 'cash'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                  : 'bg-white dark:bg-[#231812] border-[#E5D1B8] dark:border-[#3D2B20]'
              }`}
            >
              <Banknote className="w-4 h-4" />
              <span>كاش</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('card')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-extrabold border transition ${
                paymentMethod === 'card'
                  ? 'bg-sky-600 text-white border-sky-600 shadow'
                  : 'bg-white dark:bg-[#231812] border-[#E5D1B8] dark:border-[#3D2B20]'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>بطاقة / مصرف</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('credit')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-extrabold border transition ${
                paymentMethod === 'credit'
                  ? 'bg-amber-600 text-white border-amber-600 shadow'
                  : 'bg-white dark:bg-[#231812] border-[#E5D1B8] dark:border-[#3D2B20]'
              }`}
            >
              <BookUser className="w-4 h-4" />
              <span>على الحساب</span>
            </button>
          </div>

          {/* Cash Quick Change Calculator */}
          {paymentMethod === 'cash' && cart.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder={`المدفوع (${grandTotal.toFixed(2)})`}
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
                />
                {QUICK_CASH_BILLS.map((bill) => (
                  <button
                    key={bill}
                    type="button"
                    onClick={() => setAmountPaid(String(bill))}
                    className="px-2 py-1.5 rounded-lg text-[11px] font-extrabold bg-white dark:bg-[#2D1D14] border border-[#D3B08A] dark:border-[#4A3528] hover:bg-[#C87D2F] hover:text-white transition tabular-nums"
                  >
                    {bill}
                  </button>
                ))}
              </div>
              {amountPaid !== '' && (
                <div className="flex items-center justify-between text-xs font-extrabold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                  <span>الباقي للزبون:</span>
                  <span className="tabular-nums text-sm">{fmtMoney(changeDue, currency)}</span>
                </div>
              )}
            </div>
          )}

          {/* Customer Selector for Credit Sales */}
          {paymentMethod === 'credit' && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <select
                  value={customerId ?? ''}
                  onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#231812] border border-amber-400"
                >
                  <option value="">-- اختر الزبون (صاحب الحساب) --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.balance > 0 ? `(عليه ${c.balance.toFixed(2)} ${currency})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowQuickCustomer(!showQuickCustomer)}
                  className="p-2 rounded-xl bg-amber-600 text-white hover:bg-amber-700 transition"
                  title="إضافة زبون جديد سريعاً"
                >
                  <UserPlus className="w-4 h-4" />
                </button>
              </div>
              {showQuickCustomer && (
                <form onSubmit={handleCreateQuickCustomer} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="اسم الزبون"
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#231812] border border-[#D3B08A]"
                  />
                  <input
                    type="text"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="الهاتف"
                    className="w-28 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#231812] border border-[#D3B08A]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white"
                  >
                    حفظ
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Grand Total Box */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#2D1D14] text-white">
            <div>
              <div className="text-[11px] text-[#E5D1B8]">الإجمالي المطلوب</div>
              {discountAmount > 0 && (
                <div className="text-[11px] text-emerald-300 tabular-nums">
                  قبل الخصم: {fmtMoney(subtotal, currency)} (−{fmtMoney(discountAmount, currency)})
                </div>
              )}
            </div>
            <div className="text-2xl font-black text-[#F4B860] tabular-nums">
              {fmtMoney(grandTotal, currency)}
            </div>
          </div>

          {/* Primary Checkout Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={() => handleCheckout(true)}
              className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md shadow-emerald-600/25 transition disabled:opacity-45"
            >
              <Printer className="w-4 h-4" />
              <span>إتمام وطباعة</span>
            </button>
            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={() => handleCheckout(false)}
              className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-black text-sm shadow-md shadow-[#C87D2F]/25 transition disabled:opacity-45"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>إتمام سريع</span>
            </button>
          </div>

          {/* Secondary Utility Row */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleHoldOrder}
              className="flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 hover:bg-amber-200 transition disabled:opacity-40"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span>{orderType === 'dine_in' ? 'حفظ للطاولة' : 'تعليق'}</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handlePrintKitchen}
              className="flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#2D1D14] border border-[#D3B08A] dark:border-[#4A3528] hover:border-[#C87D2F] transition disabled:opacity-40"
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>تذكرة باريستا</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={clearCart}
              className="flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 transition disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>إفراغ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

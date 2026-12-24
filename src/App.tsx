import React, { useCallback, useEffect, useState } from 'react';
import {
  ShoppingCart,
  Package,
  Calculator,
  ReceiptText,
  BookUser,
  BarChart3,
  Settings,
  DownloadCloud,
  LogOut,
  Coffee,
  CheckCircle2,
  AlertCircle,
  Info,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  AppInfo,
  AppSettings,
  Category,
  Customer,
  HeldOrder,
  Product,
  ShiftSummary,
  UpdateStatus,
  UserAccount,
} from './types/pos';
import { api } from './lib/api';
import { fmtMoney } from './lib/format';
import { PosPage } from './pages/PosPage';
import { ProductsPage } from './pages/ProductsPage';
import { ClosingPage } from './pages/ClosingPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { CustomersPage } from './pages/CustomersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProductModal } from './components/ProductModal';
import { AuthScreen } from './components/AuthScreen';

type PageId = 'pos' | 'products' | 'closing' | 'expenses' | 'customers' | 'reports' | 'settings';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

const DEFAULT_APP_SETTINGS: AppSettings = {
  cafe_name: 'كافي الخط',
  cafe_phone: '',
  cafe_address: '',
  receipt_footer: 'أهلاً بكم في كافي الخط — نتشرف بزيارتكم دائماً',
  currency: 'د.ل',
  receipt_width: '80mm',
  auto_print_receipt: false,
  auto_print_kitchen: false,
  tables_count: 12,
  theme: 'light',
  require_pin: true,
  github_owner: 'tekkenimp-cloud',
  github_repo: 'kafi-alkhat-pos',
};

export default function App() {
  const [page, setPage] = useState<PageId>('pos');
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [activeShift, setActiveShift] = useState<ShiftSummary | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);

  // Mandatory Authentication Session
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [hasDefaultAdmin, setHasDefaultAdmin] = useState(false);

  // Global Product Add/Edit Modal (Admin only)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [modalDefaultCategory, setModalDefaultCategory] = useState<string | undefined>(undefined);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3800);
  }, []);

  const loadWorkspaceData = useCallback(async (user: UserAccount): Promise<void> => {
    const isAdmin = user.role === 'admin';
    const [s, info, cats, prods, custs, held, upd] = await Promise.all([
      api.getSettings(),
      api.appInfo(),
      api.listCategories(),
      api.listProducts(),
      api.listCustomers(),
      api.listHeldOrders(),
      api.getUpdaterStatus(),
    ]);
    setSettings(s);
    setAppInfo(info);
    setCategories(cats);
    setProducts(prods);
    setCustomers(custs);
    setHeldOrders(held);
    setUpdateStatus(upd);

    if (isAdmin) {
      const shift = await api.getActiveShift();
      setActiveShift(shift);
    } else {
      setActiveShift(null);
      setPage('pos');
    }
  }, []);

  const refreshAll = useCallback(async (): Promise<void> => {
    if (!currentUser) return;
    await loadWorkspaceData(currentUser);
  }, [currentUser, loadWorkspaceData]);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      try {
        const [session, s, info, upd] = await Promise.all([
          api.getAuthSession(),
          api.getSettings(),
          api.appInfo(),
          api.getUpdaterStatus(),
        ]);
        setSettings(s);
        setAppInfo(info);
        setUpdateStatus(upd);
        setHasDefaultAdmin(session.hasDefaultAdmin);

        if (session.user) {
          setCurrentUser(session.user);
          await loadWorkspaceData(session.user);
        }

        cleanup = api.onUpdaterStatus((st) => {
          setUpdateStatus(st);
          if (st.state === 'downloaded') {
            showToast(`التحديث الجديد v${st.availableVersion} جاهز للتثبيت!`, 'info');
          }
        });
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
    return () => cleanup?.();
  }, [loadWorkspaceData, showToast]);

  // Apply dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const handleAuthenticated = async (user: UserAccount) => {
    setCurrentUser(user);
    setPage('pos');
    await loadWorkspaceData(user);
    showToast(
      user.role === 'admin'
        ? `مرحباً ${user.name} — تم الدخول بصلاحية المدير الكاملة`
        : `مرحباً ${user.name} — تم تسجيل الدخول إلى الكاشير بنجاح`,
      'success'
    );
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      const session = await api.getAuthSession();
      setHasDefaultAdmin(session.hasDefaultAdmin);
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setActiveShift(null);
    setProductModalOpen(false);
    setPage('pos');
    showToast('تم تسجيل الخروج بنجاح — يمكن للعامل التالي الدخول الآن', 'info');
  };

  const handleOpenNewProduct = (defaultCategoryId?: string) => {
    if (currentUser?.role !== 'admin') return;
    setEditingProduct(null);
    setModalDefaultCategory(defaultCategoryId);
    setProductModalOpen(true);
  };

  const handleEditProduct = (prod: Product) => {
    if (currentUser?.role !== 'admin') return;
    setEditingProduct(prod);
    setModalDefaultCategory(prod.category_id);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (payload: Partial<Product>) => {
    await api.saveProduct(payload);
    await refreshAll();
    showToast(payload.id ? 'تم تحديث بيانات المنتج بنجاح' : 'تمت إضافة المنتج الجديد للمنيو بنجاح', 'success');
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#1C130E] text-white gap-3">
        <div className="text-5xl animate-bounce">☕</div>
        <div className="text-xl font-black text-[#F4B860]">كافي الخط</div>
        <div className="text-xs text-[#E5D1B8]">جاري تجهيز منظومة المبيعات...</div>
      </div>
    );
  }

  // MANDATORY LOGIN GATE: Nobody can enter or sell without signing into their account!
  if (!currentUser) {
    return (
      <AuthScreen
        cafeName={settings.cafe_name}
        hasDefaultAdmin={hasDefaultAdmin}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const cashierName = currentUser.name;
  const cashierPhone = currentUser.phone;
  const currency = settings.currency || 'د.ل';

  const allNavItems: Array<{
    id: PageId;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
    adminOnly?: boolean;
  }> = [
    { id: 'pos', label: 'الكاشير (البيع)', icon: <ShoppingCart className="w-5 h-5" />, badge: heldOrders.length || undefined },
    { id: 'products', label: 'المنتجات والجملة', icon: <Package className="w-5 h-5" />, badge: products.length, adminOnly: true },
    { id: 'closing', label: 'تقفيلة اليوم', icon: <Calculator className="w-5 h-5" />, adminOnly: true },
    { id: 'expenses', label: 'المصاريف', icon: <ReceiptText className="w-5 h-5" />, adminOnly: true },
    {
      id: 'customers',
      label: 'الديون (على الحساب)',
      icon: <BookUser className="w-5 h-5" />,
      badge: customers.filter((c) => c.balance > 0).length || undefined,
      adminOnly: true,
    },
    { id: 'reports', label: 'الفواتير والتقارير', icon: <BarChart3 className="w-5 h-5" />, adminOnly: true },
    { id: 'settings', label: 'الإعدادات والحسابات', icon: <Settings className="w-5 h-5" />, adminOnly: true },
  ];

  const visibleNavItems = allNavItems.filter((item) => !item.adminOnly || isAdmin);
  const activePage: PageId = !isAdmin ? 'pos' : page;

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#FAF6F0] dark:bg-[#140D09] text-[#1C130E] dark:text-[#FAF6F0]">
      {/* RIGHT SIDEBAR (RTL) */}
      <aside className="w-[230px] shrink-0 bg-gradient-to-b from-[#231710] via-[#1C130E] to-[#120B08] text-white flex flex-col border-l border-[#3D2B20] shadow-xl">
        {/* Café Brand Header */}
        <div className="p-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#D98B36] to-[#9A5314] flex items-center justify-center shadow-lg shadow-[#C87D2F]/30 shrink-0">
              <Coffee className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="font-black text-base text-[#F4B860] truncate">{settings.cafe_name}</div>
              <div className="text-[11px] text-[#E5D1B8]/75">منظومة المبيعات والكاشير</div>
            </div>
          </div>

          {/* Active User Card */}
          <div className="mt-3 p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 font-extrabold text-xs text-white truncate">
                {isAdmin ? (
                  <ShieldCheck className="w-4 h-4 text-[#F4B860] shrink-0" />
                ) : (
                  <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span className="truncate">{cashierName}</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                  isAdmin ? 'bg-[#C87D2F] text-white' : 'bg-emerald-600/80 text-white'
                }`}
              >
                {isAdmin ? 'مدير' : 'عامل'}
              </span>
            </div>
            {cashierPhone && (
              <div className="text-[11px] font-mono text-[#E5D1B8]/75" dir="ltr" style={{ textAlign: 'right' }}>
                {cashierPhone}
              </div>
            )}
          </div>

          {/* Live Shift Mini Ticker — ADMIN ONLY! */}
          {isAdmin && activeShift && (
            <button
              type="button"
              onClick={() => setPage('closing')}
              className="mt-2.5 w-full text-right p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
            >
              <div className="flex items-center justify-between text-[10px] text-[#E5D1B8]">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  مبيعات اليوم
                </span>
                <span className="tabular-nums">{activeShift.orders_count} فاتورة</span>
              </div>
              <div className="text-base font-black text-white tabular-nums mt-0.5">
                {fmtMoney(activeShift.total_sales, currency)}
              </div>
              <div
                className={`text-[11px] font-bold tabular-nums ${
                  activeShift.net_profit >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                الصافي: {activeShift.net_profit >= 0 ? '+' : ''}
                {fmtMoney(activeShift.net_profit, currency)}
              </div>
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-extrabold transition ${
                  active
                    ? 'bg-gradient-to-l from-[#C87D2F] to-[#A45C17] text-white shadow-md shadow-[#C87D2F]/25'
                    : 'text-[#E5D1B8]/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                      active ? 'bg-black/25 text-white' : 'bg-white/10 text-[#F4B860]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {!isAdmin && (
            <div className="mt-4 p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-[#E5D1B8]/80 leading-relaxed">
              صلاحية هذا الحساب مخصصة <strong>للبيع في الكاشير فقط</strong>. عند انتهاء ورديتك اضغط «تسجيل الخروج» ليتمكن العامل التالي من الدخول بحسابه.
            </div>
          )}
        </nav>

        {/* Bottom Footer: Update + Logout + Version */}
        <div className="p-3 border-t border-white/10 space-y-2 text-xs">
          {isAdmin && updateStatus?.state === 'downloaded' && (
            <button
              type="button"
              onClick={() => api.quitAndInstallUpdate()}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow animate-pulse"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>تثبيت التحديث v{updateStatus.availableVersion}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-red-600/90 hover:bg-red-600 text-white font-black text-xs shadow transition"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج / تبديل العامل</span>
          </button>

          <div className="flex items-center justify-between px-1 text-[#E5D1B8]/60 text-[11px]">
            <span>{settings.cafe_name}</span>
            <span className="font-mono">v{appInfo?.version || '1.1.0'}</span>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden p-4">
        {activePage === 'pos' && (
          <PosPage
            categories={categories}
            products={products}
            customers={customers}
            heldOrders={heldOrders}
            settings={settings}
            cashierName={cashierName}
            cashierPhone={cashierPhone}
            isAdmin={isAdmin}
            onLogout={handleLogout}
            onOpenNewProduct={handleOpenNewProduct}
            onGoToClosing={() => isAdmin && setPage('closing')}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}

        {isAdmin && activePage === 'products' && (
          <ProductsPage
            categories={categories}
            products={products}
            currency={currency}
            onAddProduct={handleOpenNewProduct}
            onEditProduct={handleEditProduct}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}

        {isAdmin && activePage === 'closing' && (
          <ClosingPage
            activeShift={activeShift}
            currency={currency}
            cashierName={cashierName}
            onGoToProducts={() => setPage('products')}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}

        {isAdmin && activePage === 'expenses' && (
          <ExpensesPage
            activeShiftId={activeShift?.id ?? null}
            currency={currency}
            cashierName={cashierName}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}

        {isAdmin && activePage === 'customers' && (
          <CustomersPage
            customers={customers}
            cafeName={settings.cafe_name}
            currency={currency}
            cashierName={cashierName}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}

        {isAdmin && activePage === 'reports' && (
          <ReportsPage currency={currency} onDataChanged={refreshAll} onToast={showToast} />
        )}

        {isAdmin && activePage === 'settings' && (
          <SettingsPage
            settings={settings}
            appInfo={appInfo}
            updateStatus={updateStatus}
            onSettingsUpdated={(s) => setSettings(s)}
            onDataChanged={refreshAll}
            onToast={showToast}
          />
        )}
      </main>

      {/* Global Add/Edit Product Modal (Admin Only) */}
      {isAdmin && (
        <ProductModal
          open={productModalOpen}
          categories={categories}
          defaultCategoryId={modalDefaultCategory}
          editingProduct={editingProduct}
          currency={currency}
          onClose={() => setProductModalOpen(false)}
          onSave={handleSaveProduct}
        />
      )}

      {/* Global Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 left-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-2xl border text-sm font-extrabold max-w-md transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : toast.type === 'error'
                ? 'bg-red-600 text-white border-red-500'
                : 'bg-[#2D1D14] text-white border-[#C87D2F]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <Info className="w-5 h-5 shrink-0 text-[#F4B860]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

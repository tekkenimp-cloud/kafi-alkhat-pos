import React, { useEffect, useState } from 'react';
import {
  Settings,
  Save,
  RefreshCw,
  DownloadCloud,
  HardDriveDownload,
  HardDriveUpload,
  FolderOpen,
  Shield,
  Printer,
  Github,
  Sun,
  Moon,
  UserPlus,
  Trash2,
  ExternalLink,
  Edit3,
  Power,
  X,
  Sliders,
  Wrench,
  AlertTriangle,
} from 'lucide-react';
import type {
  AppInfo,
  AppSettings,
  PrinterDeviceInfo,
  PrinterDiagnosticInfo,
  UpdateStatus,
  UserAccount,
  UserPermissions,
} from '../types/pos';
import { api } from '../lib/api';

interface SettingsPageProps {
  settings: AppSettings;
  appInfo: AppInfo | null;
  updateStatus: UpdateStatus | null;
  onSettingsUpdated: (s: AppSettings) => void;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PERMISSION_META: Array<{ key: keyof UserPermissions; label: string; desc: string }> = [
  { key: 'can_view_movement', label: 'الحركة', desc: 'معرفة مبيعاته اليوم وصافي الكاش' },
  { key: 'can_refund', label: 'الاسترجاع', desc: 'استرجاع أصناف أو فواتير' },
  { key: 'can_view_products', label: 'المنتجات والجملة', desc: 'إضافة وتعديل الأصناف وأسعار الجملة' },
  { key: 'can_view_closing', label: 'تقفيلة اليوم', desc: 'الأرباح والخسائر وإغلاق اليوم' },
  { key: 'can_view_expenses', label: 'المصاريف', desc: 'تسجيل وعرض مصاريف الكافي' },
  { key: 'can_view_customers', label: 'الديون', desc: 'إدارة حسابات الزبائن والتسديد' },
  { key: 'can_view_reports', label: 'التقارير الشاملة', desc: 'إحصائيات وتصدير Excel' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  appInfo,
  updateStatus,
  onSettingsUpdated,
  onDataChanged,
  onToast,
}) => {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);

  // Connected Windows Printers & Diagnostics
  const [printers, setPrinters] = useState<PrinterDeviceInfo[]>([]);
  const [printerDiag, setPrinterDiag] = useState<PrinterDiagnosticInfo | null>(null);
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);

  // User accounts & permissions management
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [defaultPerms, setDefaultPerms] = useState<UserPermissions | null>(null);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userPin, setUserPin] = useState('');
  const [userRole, setUserRole] = useState<'admin' | 'cashier'>('cashier');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadUsersAndPerms = async () => {
    try {
      const [uList, defP] = await Promise.all([api.listUsers(), api.getDefaultWorkerPermissions()]);
      setUsers(uList);
      setDefaultPerms(defP);
    } catch {
      // ignore
    }
  };

  const loadPrinters = async (targetPrinter?: string) => {
    setLoadingPrinters(true);
    try {
      const [list, diag] = await Promise.all([
        api.listPrinters(),
        api.diagnosePrinter(targetPrinter !== undefined ? targetPrinter : form.receipt_printer).catch(() => null),
      ]);
      setPrinters(list);
      if (diag) setPrinterDiag(diag);
    } catch {
      // ignore
    } finally {
      setLoadingPrinters(false);
    }
  };

  useEffect(() => {
    loadUsersAndPerms();
    loadPrinters(settings.receipt_printer);
  }, []);

  const handleTestPrint = async () => {
    setTestingPrint(true);
    try {
      await api.testPrint({
        deviceName: form.receipt_printer,
        receiptWidth: form.receipt_width,
        silent: form.silent_print,
      });
      onToast('تم إرسال ورقة اختبار الطباعة بنجاح ✓', 'success');
      loadPrinters(form.receipt_printer);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر اختبار الطباعة — تأكد من تشغيل الطابعة', 'error');
      loadPrinters(form.receipt_printer);
    } finally {
      setTestingPrint(false);
    }
  };

  const handleWindowsPrinterTool = async (action: 'testPage' | 'properties' | 'queue') => {
    try {
      await api.windowsPrinterAction(action, form.receipt_printer);
      if (action === 'testPage') {
        onToast('تم إرسال صفحة اختبار ويندوز الأصلية للطابعة — راقب خروج الورقة الآن', 'info');
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر فتح أداة الطابعة', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      onSettingsUpdated(updated);
      onToast('تم حفظ إعدادات المنظومة بنجاح', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات', 'error');
    } finally {
      setSaving(false);
    }
  };

  const resetUserForm = () => {
    setEditingUserId(null);
    setUserName('');
    setUserPhone('');
    setUserPin('');
    setUserRole('cashier');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveUser({
        id: editingUserId ?? undefined,
        name: userName.trim(),
        phone: userPhone.trim(),
        pin: userPin.trim() || undefined,
        role: userRole,
        active: true,
      });
      resetUserForm();
      await loadUsersAndPerms();
      onToast(editingUserId ? 'تم تحديث بيانات الحساب بنجاح' : 'تم إنشاء الحساب الجديد بنجاح', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ الحساب', 'error');
    }
  };

  const handleToggleUserPerm = async (u: UserAccount, key: keyof UserPermissions) => {
    if (u.role === 'admin') return;
    try {
      const nextVal = !u.permissions[key];
      await api.updateUserPermissions(u.id, { [key]: nextVal });
      await loadUsersAndPerms();
      onToast(`تم ${nextVal ? 'تفعيل' : 'إخفاء'} صلاحية «${PERMISSION_META.find((m) => m.key === key)?.label}» لـ ${u.name}`, 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تحديث الصلاحية', 'error');
    }
  };

  const handleToggleDefaultPerm = async (key: keyof UserPermissions) => {
    if (!defaultPerms) return;
    try {
      const updated = await api.updateDefaultWorkerPermissions({ [key]: !defaultPerms[key] });
      setDefaultPerms(updated);
      onToast('تم حفظ الصلاحيات الافتراضية للعمال الجدد', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر التحديث', 'error');
    }
  };

  const handleToggleUserActive = async (u: UserAccount) => {
    try {
      await api.saveUser({
        id: u.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        active: !u.active,
      });
      await loadUsersAndPerms();
      onToast(u.active ? `تم إيقاف حساب "${u.name}"` : `تم تفعيل حساب "${u.name}"`, 'info');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تحديث الحالة', 'error');
    }
  };

  const handleBackup = async () => {
    try {
      const res = await api.backupDatabase();
      if (res.saved) {
        onToast('تم حفظ النسخة الاحتياطية بنجاح', 'success');
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'فشل النسخ الاحتياطي', 'error');
    }
  };

  const handleRestore = async () => {
    if (!window.confirm('هل أنت متأكد من استعادة نسخة احتياطية؟ سيتم استبدال البيانات الحالية وحفظ نسخة أمان تلقائية منها.')) {
      return;
    }
    try {
      const res = await api.restoreDatabase();
      if (res.restored) {
        await onDataChanged();
        onToast('تمت استعادة النسخة الاحتياطية بنجاح!', 'success');
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'فشلت الاستعادة', 'error');
    }
  };

  const handleCheckUpdates = async () => {
    try {
      await api.checkForUpdates();
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر فحص التحديثات', 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto space-y-5 pb-8 pl-1">
      <div>
        <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0] flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#C87D2F]" />
          <span>الإعدادات، الصلاحيات، وحسابات العمال</span>
        </h1>
        <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
          تحكم كامل من حساب المدير في إظهار أو إخفاء الصلاحيات لكل عامل، وتعديل رموز الدخول، وتحديثات GitHub
        </p>
      </div>

      {/* USERS & GRANULAR PERMISSIONS MANAGEMENT (ADMIN CONTROL CENTER) */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border-2 border-[#C87D2F]/60 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-lg flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#C87D2F]" />
              <span>إدارة الحسابات وصلاحيات العمال (تحكم المدير)</span>
            </h2>
            <p className="text-xs text-[#5C3418] dark:text-[#D3B08A]">
              يمكنك إظهار أو إخفاء أي قسم لكل عامل بضغطة زر واحدة — الصلاحية الافتراضية للعمال هي «المبيع + الحركة + الاسترجاع» فقط.
            </p>
          </div>
          {editingUserId && (
            <button
              type="button"
              onClick={resetUserForm}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 dark:bg-[#2D1D14]"
            >
              <X className="w-3.5 h-3.5" /> إلغاء التعديل
            </button>
          )}
        </div>

        {/* Default Permissions for Newly Registered Workers */}
        {defaultPerms && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-amber-950 dark:text-amber-200">
              <Sliders className="w-4 h-4 text-[#C87D2F]" />
              <span>الصلاحيات الافتراضية لأي عامل جديد ينشئ حسابه:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 text-white">
                ✓ المبيع (دائماً)
              </span>
              {PERMISSION_META.map((pm) => {
                const on = defaultPerms[pm.key];
                return (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => handleToggleDefaultPerm(pm.key)}
                    title={pm.desc}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                      on
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white dark:bg-[#1A110C] text-[#5C3418] dark:text-[#D3B08A] border-[#D3B08A] dark:border-[#4A3528] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {on ? '✓ ' : '✕ '}
                    {pm.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Add / Edit User Form */}
        <form
          onSubmit={handleSaveUser}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 p-3.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#E5D1B8] dark:border-[#3D2B20]"
        >
          <input
            type="text"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder="الاسم الكامل *"
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
          />
          <input
            type="tel"
            value={userPhone}
            onChange={(e) => setUserPhone(e.target.value)}
            placeholder="رقم الهاتف (091XXXXXXX) *"
            dir="ltr"
            className="px-3 py-2 rounded-xl text-xs font-extrabold text-right font-mono bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
          />
          <input
            type="text"
            value={userPin}
            onChange={(e) => setUserPin(e.target.value)}
            placeholder={editingUserId ? 'رمز سري جديد (اختياري عند التعديل)' : 'الرمز السري (4 أرقام+) *'}
            dir="ltr"
            className="px-3 py-2 rounded-xl text-xs font-extrabold text-right font-mono bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
          />
          <select
            value={userRole}
            onChange={(e) => setUserRole(e.target.value as 'admin' | 'cashier')}
            className="px-3 py-2 rounded-xl text-xs font-extrabold bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528]"
          >
            <option value="cashier">👤 عامل كاشير (صلاحيات محددة)</option>
            <option value="admin">👑 مدير / صاحب القهوة (كامل الصلاحيات)</option>
          </select>
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl text-xs font-black bg-[#C87D2F] hover:bg-[#B06620] text-white shadow transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>{editingUserId ? 'حفظ التعديل' : 'إنشاء حساب'}</span>
          </button>
        </form>

        {/* Registered Users & Per-Worker Permission Switches */}
        <div className="space-y-2.5">
          {users.map((u) => (
            <div
              key={u.id}
              className={`p-3.5 rounded-xl border border-[#E5D1B8] dark:border-[#3D2B20] bg-[#FAF6F0]/60 dark:bg-[#1A110C]/80 space-y-2.5 ${
                !u.active ? 'opacity-55' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="font-black text-sm">{u.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-extrabold ${
                      u.role === 'admin'
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300'
                    }`}
                  >
                    {u.role === 'admin' ? '👑 مدير (كامل الصلاحيات)' : '👤 عامل'}
                  </span>
                  <span className="font-mono font-bold opacity-80" dir="ltr">
                    📞 {u.phone || '-'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold ${
                      u.active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    {u.active ? 'نشط' : 'موقوف / بانتظار التفعيل'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(u.id);
                      setUserName(u.name);
                      setUserPhone(u.phone);
                      setUserPin('');
                      setUserRole(u.role);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-[#2D1D14] border border-[#D3B08A] hover:bg-[#C87D2F] hover:text-white transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> تعديل / تغيير الرمز
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleUserActive(u)}
                    className={`p-1.5 rounded-lg transition ${
                      u.active
                        ? 'bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                    }`}
                    title={u.active ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`حذف حساب "${u.name}" نهائياً؟`)) return;
                      try {
                        await api.deleteUser(u.id);
                        await loadUsersAndPerms();
                        onToast('تم حذف الحساب', 'info');
                      } catch (err: unknown) {
                        onToast(err instanceof Error ? err.message : 'تعذر الحذف', 'error');
                      }
                    }}
                    className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 hover:bg-red-600 hover:text-white transition"
                    title="حذف الحساب"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Per-Worker Live Permission Toggles */}
              {u.role !== 'admin' && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E5D1B8]/70 dark:border-[#34241A]">
                  <span className="text-[11px] font-extrabold text-[#8F4E17] dark:text-[#D3B08A] ml-1">
                    صلاحيات هذا العامل:
                  </span>
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-600/90 text-white">
                    ✓ المبيع
                  </span>
                  {PERMISSION_META.map((pm) => {
                    const enabled = Boolean(u.permissions?.[pm.key]);
                    return (
                      <button
                        key={pm.key}
                        type="button"
                        onClick={() => handleToggleUserPerm(u, pm.key)}
                        title={pm.desc}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition ${
                          enabled
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-[#231812] text-[#5C3418] dark:text-[#D3B08A] border-[#D3B08A] dark:border-[#4A3528] opacity-70 hover:opacity-100'
                        }`}
                      >
                        {enabled ? '✓ ' : '✕ '}
                        {pm.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* GitHub Auto-Update Card */}
      <div className="p-5 rounded-2xl bg-gradient-to-l from-[#2D1D14] to-[#1C130E] text-white border border-[#4A3528] shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#C87D2F]/20 border border-[#C87D2F]/40 flex items-center justify-center">
              <Github className="w-6 h-6 text-[#F4B860]" />
            </div>
            <div>
              <h2 className="text-lg font-black">مركز التحديث التلقائي عبر GitHub</h2>
              <p className="text-xs text-[#E5D1B8]">
                الإصدار الحالي المثبّت: <strong className="text-[#F4B860]">v{appInfo?.version || '1.2.0'}</strong> • المستودع:{' '}
                <span className="font-mono text-xs">{form.github_owner}/{form.github_repo}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {updateStatus?.state === 'downloaded' ? (
              <button
                type="button"
                onClick={() => api.quitAndInstallUpdate()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg animate-pulse"
              >
                <DownloadCloud className="w-4 h-4" />
                <span>تثبيت التحديث v{updateStatus.availableVersion} وإعادة التشغيل</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={updateStatus?.state === 'checking' || updateStatus?.state === 'downloading'}
                onClick={handleCheckUpdates}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-extrabold text-sm shadow transition disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    updateStatus?.state === 'checking' || updateStatus?.state === 'downloading' ? 'animate-spin' : ''
                  }`}
                />
                <span>فحص التحديثات الآن</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => api.openExternalUrl(`https://github.com/${form.github_owner}/${form.github_repo}/releases`)}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition"
              title="فتح صفحة الإصدارات على GitHub"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
        </div>

        {updateStatus?.message && (
          <div className="p-3 rounded-xl bg-black/30 border border-white/10 text-xs font-bold text-[#FAF6F0] space-y-2">
            <div>{updateStatus.message}</div>
            {updateStatus.state === 'downloading' && typeof updateStatus.progress === 'number' && (
              <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#F4B860] transition-all"
                  style={{ width: `${updateStatus.progress}%` }}
                />
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-bold text-[#E5D1B8] mb-1">اسم حساب GitHub (Owner)</label>
            <input
              type="text"
              value={form.github_owner}
              onChange={(e) => setForm({ ...form, github_owner: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm font-mono text-white"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#E5D1B8] mb-1">اسم المستودع (Repository)</label>
            <input
              type="text"
              value={form.github_repo}
              onChange={(e) => setForm({ ...form, github_repo: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm font-mono text-white"
              dir="ltr"
            />
          </div>
        </div>
      </div>

      {/* Main Café & Printer Settings Form */}
      <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-3.5">
          <h3 className="font-black text-base">بيانات الكافي والمظهر</h3>

          <div>
            <label className="block text-xs font-bold mb-1">اسم الكافي (يظهر في الفواتير والواجهة)</label>
            <input
              type="text"
              value={form.cafe_name}
              onChange={(e) => setForm({ ...form, cafe_name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-extrabold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
              <input
                type="text"
                value={form.cafe_phone}
                onChange={(e) => setForm({ ...form, cafe_phone: e.target.value })}
                placeholder="091-XXXXXXX"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">العملة</label>
              <input
                type="text"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">العنوان (اختياري — يظهر على الفاتورة)</label>
            <input
              type="text"
              value={form.cafe_address}
              onChange={(e) => setForm({ ...form, cafe_address: e.target.value })}
              placeholder="مثال: طرابلس / بنغازي — شارع..."
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">عبارة أسفل الفاتورة</label>
            <input
              type="text"
              value={form.receipt_footer}
              onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold mb-1">عدد طاولات الكافي</label>
              <input
                type="number"
                min="1"
                max="60"
                value={form.tables_count}
                onChange={(e) => setForm({ ...form, tables_count: Number(e.target.value || 12) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">مظهر المنظومة</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, theme: 'light' })}
                  className={`flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold border ${
                    form.theme === 'light' ? 'bg-[#C87D2F] text-white border-[#C87D2F]' : 'border-[#D3B08A]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> فاتح
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, theme: 'dark' })}
                  className={`flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold border ${
                    form.theme === 'dark' ? 'bg-[#2D1D14] text-white border-[#C87D2F]' : 'border-[#D3B08A]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> داكن
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Printer & Backup */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-black text-base flex items-center gap-2">
              <Printer className="w-4 h-4 text-[#C87D2F]" /> إعدادات الطباعة والفواتير والنسخ الاحتياطي
            </h3>
            <button
              type="button"
              onClick={() => loadPrinters(form.receipt_printer)}
              disabled={loadingPrinters}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] hover:border-[#C87D2F] transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPrinters ? 'animate-spin' : ''}`} />
              <span>فحص وتحديث الطابعات</span>
            </button>
          </div>

          {/* Default Receipt Printer Selector */}
          <div className="p-3.5 rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border-2 border-[#C87D2F]/50 space-y-3">
            <div>
              <label className="block text-xs font-black text-[#2D1D14] dark:text-[#F4B860] mb-1">
                🖨️ الطابعة الافتراضية لفواتير الكاشير
              </label>
              <select
                value={form.receipt_printer || ''}
                onChange={async (e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, receipt_printer: val }));
                  loadPrinters(val);
                  try {
                    const updated = await api.updateSettings({ receipt_printer: val });
                    onSettingsUpdated(updated);
                    onToast(`تم تعيين طابعة الفواتير: ${val || 'افتراضية الويندوز'} ✓`, 'success');
                  } catch {
                    // ignore
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-xs font-extrabold"
              >
                <option value="">الطابعة الافتراضية لويندوز (تلقائي)</option>
                {printers.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.displayName} {p.isDefault ? '★ (افتراضية الويندوز)' : ''}
                  </option>
                ))}
              </select>
              {printers.length === 0 && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 mt-1 font-semibold">
                  لم يتم العثور على طابعات مثبّتة — تأكد من توصيل الطابعة واضغط «تحديث الطابعات».
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                ☕ طابعة تذكرة الباريستا / المطبخ (اختياري)
              </label>
              <select
                value={form.kitchen_printer || ''}
                onChange={async (e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, kitchen_printer: val }));
                  try {
                    const updated = await api.updateSettings({ kitchen_printer: val });
                    onSettingsUpdated(updated);
                  } catch {
                    // ignore
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-xs font-bold"
              >
                <option value="">نفس طابعة فواتير الكاشير</option>
                {printers.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.displayName} {p.isDefault ? '★' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.silent_print !== false}
                  onChange={(e) => setForm({ ...form, silent_print: e.target.checked })}
                  className="w-4 h-4 accent-[#C87D2F]"
                />
                <span className="text-xs font-extrabold">طباعة فورية مباشرة (بدون نافذة الطباعة)</span>
              </label>

              <button
                type="button"
                disabled={testingPrint}
                onClick={handleTestPrint}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2D1D14] hover:bg-[#3F281C] dark:bg-[#C87D2F] text-white text-xs font-black shadow transition disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{testingPrint ? 'جاري الطباعة...' : 'تجربة الطباعة الآن'}</span>
              </button>
            </div>

            {/* Live Windows Printer Diagnostics & Port Fix Tools */}
            {printerDiag && (
              <div className="pt-2.5 border-t border-[#D3B08A]/60 dark:border-[#4A3528] space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1A110C] border border-[#D3B08A]">
                    المنفذ: <strong className="font-mono">{printerDiag.portName || 'غير محدد'}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1A110C] border border-[#D3B08A]">
                    الحالة: <strong>{printerDiag.status}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1A110C] border border-[#D3B08A]">
                    المعلّق في الطابور: <strong className="tabular-nums">{printerDiag.jobCount}</strong>
                  </span>
                  {printerDiag.usbPorts.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1A110C] border border-[#D3B08A]">
                      منافذ USB: <strong className="font-mono">{printerDiag.usbPorts.join(', ')}</strong>
                    </span>
                  )}
                </div>

                {printerDiag.warning && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 text-xs font-extrabold leading-relaxed">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{printerDiag.warning}</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleWindowsPrinterTool('testPage')}
                    className="py-1.5 px-2 rounded-lg text-[11px] font-extrabold bg-white dark:bg-[#1A110C] border border-[#D3B08A] hover:border-[#C87D2F] transition"
                  >
                    اختبار ويندوز
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWindowsPrinterTool('properties')}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold bg-amber-600 hover:bg-amber-700 text-white transition"
                  >
                    <Wrench className="w-3 h-3" /> خصائص (المنفذ)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWindowsPrinterTool('queue')}
                    className="py-1.5 px-2 rounded-lg text-[11px] font-extrabold bg-white dark:bg-[#1A110C] border border-[#D3B08A] hover:border-[#C87D2F] transition"
                  >
                    طابور الطباعة
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">مقاس ورق طابعة الكاشير الحرارية</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, receipt_width: '80mm' })}
                className={`py-2.5 rounded-xl text-xs font-extrabold border ${
                  form.receipt_width === '80mm' ? 'bg-[#2D1D14] text-white border-[#2D1D14] dark:bg-[#C87D2F]' : 'border-[#D3B08A]'
                }`}
              >
                80mm (الأكثر شيوعاً)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, receipt_width: '58mm' })}
                className={`py-2.5 rounded-xl text-xs font-extrabold border ${
                  form.receipt_width === '58mm' ? 'bg-[#2D1D14] text-white border-[#2D1D14] dark:bg-[#C87D2F]' : 'border-[#D3B08A]'
                }`}
              >
                58mm (صغير)
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] cursor-pointer">
            <span className="text-xs font-bold">طباعة الفاتورة تلقائياً عند كل عملية بيع</span>
            <input
              type="checkbox"
              checked={form.auto_print_receipt}
              onChange={(e) => setForm({ ...form, auto_print_receipt: e.target.checked })}
              className="w-5 h-5 accent-[#C87D2F]"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] cursor-pointer">
            <span className="text-xs font-bold">طباعة تذكرة الباريستا / المطبخ تلقائياً عند البيع</span>
            <input
              type="checkbox"
              checked={form.auto_print_kitchen}
              onChange={(e) => setForm({ ...form, auto_print_kitchen: e.target.checked })}
              className="w-5 h-5 accent-[#C87D2F]"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-black text-sm shadow-lg transition"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ جميع الإعدادات'}</span>
          </button>

          <div className="pt-2 border-t border-[#E5D1B8] dark:border-[#3D2B20] space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleBackup}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
              >
                <HardDriveDownload className="w-4 h-4" /> نسخة احتياطية
              </button>
              <button
                type="button"
                onClick={handleRestore}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"
              >
                <HardDriveUpload className="w-4 h-4" /> استعادة نسخة
              </button>
              <button
                type="button"
                onClick={() => api.openBackupsFolder()}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] text-xs font-extrabold"
              >
                <FolderOpen className="w-4 h-4" /> مجلد النسخ
              </button>
            </div>
            {appInfo && (
              <div className="text-[11px] font-mono opacity-65 truncate" dir="ltr" title={appInfo.dbPath}>
                DB: {appInfo.dbPath}
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

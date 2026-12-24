import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Save,
  AlertTriangle,
  FolderPlus,
  Check,
  TrendingUp,
} from 'lucide-react';
import type { Category, Product } from '../types/pos';
import { fmtMoney } from '../lib/format';
import { api } from '../lib/api';

interface ProductsPageProps {
  categories: Category[];
  products: Product[];
  currency: string;
  onAddProduct: (catId?: string) => void;
  onEditProduct: (prod: Product) => void;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({
  categories,
  products,
  currency,
  onAddProduct,
  onEditProduct,
  onDataChanged,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [draftEdits, setDraftEdits] = useState<Record<number, { price: string; cost_price: string }>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Add category inline
  const [showAddCat, setShowAddCat] = useState(false);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('✨');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.category_id !== catFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.category_name || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, catFilter, search]);

  const missingCostCount = useMemo(() => products.filter((p) => p.cost_price <= 0).length, [products]);
  const lowStockCount = useMemo(
    () => products.filter((p) => p.track_stock && p.stock_qty <= p.low_stock_threshold).length,
    [products]
  );

  const pendingEditCount = Object.keys(draftEdits).length;

  const updateInlineField = (p: Product, field: 'price' | 'cost_price', value: string) => {
    setDraftEdits((prev) => ({
      ...prev,
      [p.id]: {
        price: prev[p.id]?.price ?? String(p.price),
        cost_price: prev[p.id]?.cost_price ?? String(p.cost_price),
        [field]: value,
      },
    }));
  };

  const handleSaveAllInline = async () => {
    const entries = Object.entries(draftEdits);
    if (entries.length === 0) return;
    setSavingBulk(true);
    try {
      const updates = entries.map(([id, vals]) => ({
        id: Number(id),
        price: Math.max(0, Number(vals.price || 0)),
        cost_price: Math.max(0, Number(vals.cost_price || 0)),
      }));
      await api.bulkUpdateProductCosts(updates);
      setDraftEdits({});
      await onDataChanged();
      onToast(`تم حفظ أسعار البيع والجملة لـ ${updates.length} أصناف بنجاح`, 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ التعديلات', 'error');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!window.confirm(`هل تريد حذف "${p.name}" من المنيو؟`)) return;
    try {
      await api.deleteProduct(p.id);
      await onDataChanged();
      onToast(`تم حذف "${p.name}"`, 'info');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف الصنف', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      await api.saveCategory({ name: catName.trim(), icon: catIcon || '✨', color: '#B45309' });
      setCatName('');
      setShowAddCat(false);
      await onDataChanged();
      onToast('تمت إضافة القسم الجديد بنجاح', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة القسم', 'error');
    }
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0]">
            المنتجات وأسعار الجملة والمخزون
          </h1>
          <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
            أضف منتجات جديدة أو عدّل سعر البيع وسعر الجملة مباشرة من الجدول لحساب أرباحك بدقة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingEditCount > 0 && (
            <button
              type="button"
              disabled={savingBulk}
              onClick={handleSaveAllInline}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 transition animate-pulse"
            >
              <Save className="w-4 h-4" />
              <span>حفظ تعديلات الأسعار ({pendingEditCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddCat(!showAddCat)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#231812] border border-[#D3B08A] dark:border-[#4A3528] font-bold text-sm hover:border-[#C87D2F] transition"
          >
            <FolderPlus className="w-4 h-4 text-[#C87D2F]" />
            <span>قسم جديد</span>
          </button>
          <button
            type="button"
            onClick={() => onAddProduct(catFilter !== 'all' ? catFilter : undefined)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-extrabold text-sm shadow-md transition"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة منتج جديد</span>
          </button>
        </div>
      </div>

      {/* Add Category Quick Form */}
      {showAddCat && (
        <form
          onSubmit={handleAddCategory}
          className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-2xl bg-white dark:bg-[#231812] border border-[#C87D2F] shadow-sm"
        >
          <span className="text-sm font-extrabold">إضافة قسم جديد:</span>
          <input
            type="text"
            value={catIcon}
            onChange={(e) => setCatIcon(e.target.value)}
            className="w-14 text-center py-2 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C]"
            placeholder="✨"
          />
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="مثال: شيشة، فطور صباحي، كوكتيلات..."
            className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] text-sm font-semibold"
          />
          <button
            type="submit"
            className="flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-sm"
          >
            <Check className="w-4 h-4" />
            حفظ القسم
          </button>
        </form>
      )}

      {/* Smart Alerts */}
      {(missingCostCount > 0 || lowStockCount > 0) && (
        <div className="flex flex-wrap gap-2.5">
          {missingCostCount > 0 && (
            <div className="flex-1 min-w-[260px] flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold">
              <TrendingUp className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                يوجد <strong>{missingCostCount}</strong> صنف بدون سعر جملة مسجّل — يمكنك كتابة سعر الجملة مباشرة في الجدول أدناه ثم الضغط على "حفظ تعديلات الأسعار" لحساب أرباحك الصافية بدقة 100%!
              </span>
            </div>
          )}
          {lowStockCount > 0 && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-red-800 dark:text-red-200 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>تنبيه مخزون: {lowStockCount} أصناف قاربت على النفاد</span>
            </div>
          )}
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو القسم..."
            className="w-full pr-10 pl-4 py-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-sm font-semibold"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-4 py-2 rounded-xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] text-sm font-bold"
        >
          <option value="all">جميع الأقسام ({products.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name} ({c.product_count || 0})
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] shadow-sm">
        <table className="w-full text-right border-collapse">
          <thead className="sticky top-0 z-10 bg-[#2D1D14] text-white text-xs">
            <tr>
              <th className="py-3 px-4 font-extrabold">المنتج</th>
              <th className="py-3 px-3 font-extrabold">القسم</th>
              <th className="py-3 px-3 font-extrabold w-36">سعر البيع ({currency})</th>
              <th className="py-3 px-3 font-extrabold w-40">سعر الجملة ({currency})</th>
              <th className="py-3 px-3 font-extrabold">الربح / قطعة</th>
              <th className="py-3 px-3 font-extrabold">المخزون</th>
              <th className="py-3 px-3 font-extrabold">الحالة</th>
              <th className="py-3 px-4 font-extrabold text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A] text-sm">
            {filtered.map((p) => {
              const draft = draftEdits[p.id];
              const curPrice = draft ? Number(draft.price || 0) : p.price;
              const curCost = draft ? Number(draft.cost_price || 0) : p.cost_price;
              const unitProfit = curPrice - curCost;
              const margin = curPrice > 0 ? Math.round((unitProfit / curPrice) * 100) : 0;

              return (
                <tr
                  key={p.id}
                  className={`hover:bg-[#FAF6F0]/80 dark:hover:bg-[#2A1D16] transition ${
                    draft ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''
                  }`}
                >
                  <td className="py-2.5 px-4 font-extrabold text-[#1C130E] dark:text-[#FAF6F0]">
                    <span className="ml-2 text-lg">{p.icon || '☕'}</span>
                    {p.name}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-bold text-[#5C3418] dark:text-[#D3B08A]">
                    {p.category_name}
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={draft ? draft.price : String(p.price)}
                      onChange={(e) => updateInlineField(p, 'price', e.target.value)}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] font-extrabold tabular-nums text-sm"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={draft ? draft.cost_price : String(p.cost_price)}
                      onChange={(e) => updateInlineField(p, 'cost_price', e.target.value)}
                      placeholder="أدخل الجملة"
                      className={`w-28 px-2.5 py-1.5 rounded-lg border font-extrabold tabular-nums text-sm ${
                        curCost <= 0
                          ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                          : 'border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C]'
                      }`}
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums ${
                        unitProfit > 0
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : unitProfit < 0
                            ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600'
                      }`}
                    >
                      {fmtMoney(unitProfit, currency)} ({margin}%)
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs font-bold tabular-nums">
                    {p.track_stock ? (
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          p.stock_qty <= p.low_stock_threshold
                            ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                            : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                        }`}
                      >
                        {p.stock_qty} قطعة
                      </span>
                    ) : (
                      <span className="text-[#8F4E17]/60">غير محدود</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        p.available
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-gray-200 dark:bg-gray-800 text-gray-600'
                      }`}
                    >
                      {p.available ? 'متاح' : 'مخفي'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="p-1.5 rounded-lg bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-[#C87D2F] hover:text-white transition"
                        title="تعديل كامل"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p)}
                        className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 hover:bg-red-600 hover:text-white transition"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

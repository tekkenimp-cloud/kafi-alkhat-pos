import React, { useEffect, useState } from 'react';
import { X, Save, TrendingUp, Package } from 'lucide-react';
import type { Category, Product } from '../types/pos';
import { fmtMoney } from '../lib/format';

interface ProductModalProps {
  open: boolean;
  categories: Category[];
  defaultCategoryId?: string;
  editingProduct?: Product | null;
  currency: string;
  onClose: () => void;
  onSave: (payload: Partial<Product>) => Promise<void>;
}

const ICONS = ['☕', '🍵', '🥛', '🍫', '🥪', '🌯', '🌮', '🥩', '🍳', '🥭', '🍓', '🥤', '🧃', '🥫', '⚡', '💧', '🍰', '🍩', '🥐', '🌙', '✨', '🧊'];

export const ProductModal: React.FC<ProductModalProps> = ({
  open,
  categories,
  defaultCategoryId,
  editingProduct,
  currency,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [icon, setIcon] = useState('☕');
  const [trackStock, setTrackStock] = useState(false);
  const [stockQty, setStockQty] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [available, setAvailable] = useState(true);
  const [barcode, setBarcode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingProduct) {
      setName(editingProduct.name);
      setCategoryId(editingProduct.category_id);
      setPrice(String(editingProduct.price));
      setCostPrice(String(editingProduct.cost_price));
      setIcon(editingProduct.icon || '☕');
      setTrackStock(Boolean(editingProduct.track_stock));
      setStockQty(String(editingProduct.stock_qty || 0));
      setLowStockThreshold(String(editingProduct.low_stock_threshold ?? 5));
      setAvailable(Boolean(editingProduct.available));
      setBarcode(editingProduct.barcode || '');
    } else {
      setName('');
      setCategoryId(defaultCategoryId || categories[0]?.id || 'hot-drinks');
      setPrice('');
      setCostPrice('');
      setIcon('☕');
      setTrackStock(false);
      setStockQty('0');
      setLowStockThreshold('5');
      setAvailable(true);
      setBarcode('');
    }
  }, [open, editingProduct, defaultCategoryId, categories]);

  if (!open) return null;

  const numPrice = Number(price || 0);
  const numCost = Number(costPrice || 0);
  const unitProfit = numPrice - numCost;
  const margin = numPrice > 0 ? Math.round((unitProfit / numPrice) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('يرجى كتابة اسم المنتج');
      return;
    }
    if (price === '' || Number.isNaN(numPrice) || numPrice < 0) {
      setError('يرجى إدخال سعر البيع بشكل صحيح');
      return;
    }
    if (Number.isNaN(numCost) || numCost < 0) {
      setError('يرجى إدخال سعر الجملة بشكل صحيح');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: editingProduct?.id,
        name: name.trim(),
        category_id: categoryId,
        price: numPrice,
        cost_price: numCost,
        icon,
        track_stock: trackStock,
        stock_qty: Number(stockQty || 0),
        low_stock_threshold: Number(lowStockThreshold || 5),
        available,
        barcode: barcode.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ المنتج');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-l from-[#2D1D14] to-[#4A2D1B] text-white">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{icon}</span>
            <div>
              <h2 className="text-lg font-extrabold">
                {editingProduct ? 'تعديل المنتج وسعر الجملة' : 'إضافة منتج جديد للمنيو'}
              </h2>
              <p className="text-xs text-[#E5D1B8]">حدد سعر البيع وسعر الجملة لحساب الربح بدقة تلقائياً</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold mb-1.5 text-[#2D1D14] dark:text-[#F2E8DA]">
                اسم المنتج *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: كنافة، عصير تمر هندي، إسبريسو..."
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] text-[#1C130E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-1.5 text-[#2D1D14] dark:text-[#F2E8DA]">
                القسم *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] text-[#1C130E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold mb-1.5 text-[#2D1D14] dark:text-[#F2E8DA]">
                سعر البيع للزبون ({currency}) *
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] text-[#1C130E] dark:text-white font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-1.5 text-[#2D1D14] dark:text-[#F2E8DA]">
                سعر الجملة / التكلفة ({currency})
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] text-[#1C130E] dark:text-white font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
              />
            </div>
          </div>

          {/* Live Profit Preview Banner */}
          <div
            className={`flex items-center justify-between p-3.5 rounded-xl border ${
              unitProfit >= 0
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <TrendingUp className="w-4 h-4" />
              <span>صافي الربح في كل قطعة:</span>
            </div>
            <div className="font-extrabold text-base tabular-nums">
              {fmtMoney(unitProfit, currency)} ({margin}%)
            </div>
          </div>

          {/* Icon picker */}
          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#5C3418] dark:text-[#D3B08A]">
              أيقونة المنتج
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center border transition ${
                    icon === em
                      ? 'bg-[#C87D2F] border-[#C87D2F] scale-105 shadow'
                      : 'bg-[#FAF6F0] dark:bg-[#1A110C] border-[#E5D1B8] dark:border-[#3D2B20] hover:border-[#C87D2F]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          {/* Stock tracking optional */}
          <div className="p-3.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-2 text-sm font-bold text-[#2D1D14] dark:text-[#F2E8DA]">
                <Package className="w-4 h-4 text-[#C87D2F]" />
                تتبع المخزون لهذا الصنف (مفيد للمشروبات المعلبة مثل ريدبول، سنتوب، ماء...)
              </span>
              <input
                type="checkbox"
                checked={trackStock}
                onChange={(e) => setTrackStock(e.target.checked)}
                className="w-5 h-5 accent-[#C87D2F] rounded cursor-pointer"
              />
            </label>

            {trackStock && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold mb-1 text-[#5C3418] dark:text-[#D3B08A]">
                    الكمية المتوفرة حالياً
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D3B08A] dark:border-[#4A3528] bg-white dark:bg-[#231812] font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 text-[#5C3418] dark:text-[#D3B08A]">
                    تنبيه عند وصول الكمية إلى
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D3B08A] dark:border-[#4A3528] bg-white dark:bg-[#231812] font-bold tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-bold mb-1 text-[#5C3418] dark:text-[#D3B08A]">
                باركود / كود اختصار (اختياري)
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="اختياري"
                className="w-full px-3 py-2 rounded-xl border border-[#D3B08A] dark:border-[#4A3528] bg-[#FAF6F0] dark:bg-[#1A110C] text-sm"
              />
            </div>

            <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="w-5 h-5 accent-emerald-600 cursor-pointer"
              />
              <span className="text-sm font-bold text-[#2D1D14] dark:text-[#F2E8DA]">
                متاح للبيع على شاشة الكاشير
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5D1B8] dark:border-[#3D2B20]">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl font-bold text-sm border border-[#D3B08A] dark:border-[#4A3528] hover:bg-[#FAF6F0] dark:hover:bg-[#2D1D14] transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-extrabold text-sm bg-[#C87D2F] hover:bg-[#B06620] text-white shadow-lg shadow-[#C87D2F]/25 transition disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'جاري الحفظ...' : editingProduct ? 'حفظ التعديلات' : 'إضافة المنتج الآن'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

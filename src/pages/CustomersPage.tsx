import React, { useState } from 'react';
import {
  BookUser,
  UserPlus,
  Banknote,
  FileText,
  Trash2,
  Phone,
  MessageCircle,
  X,
} from 'lucide-react';
import type { Customer, DebtPayment, Order } from '../types/pos';
import { fmtDateTime, fmtMoney } from '../lib/format';
import { api } from '../lib/api';

interface CustomersPageProps {
  customers: Customer[];
  cafeName: string;
  currency: string;
  cashierName: string;
  onDataChanged: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({
  customers,
  cafeName,
  currency,
  cashierName,
  onDataChanged,
  onToast,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [creditLimit, setCreditLimit] = useState('0');

  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'card'>('cash');
  const [payNotes, setPayNotes] = useState('');

  const [statement, setStatement] = useState<{
    customer: Customer;
    orders: Order[];
    payments: DebtPayment[];
  } | null>(null);

  const totalDebt = customers.reduce((s, c) => s + Number(c.balance || 0), 0);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast('يرجى إدخال اسم الزبون', 'error');
      return;
    }
    try {
      await api.saveCustomer({
        name: name.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
        credit_limit: Math.max(0, Number(creditLimit || 0)),
      });
      setName('');
      setPhone('');
      setNotes('');
      setCreditLimit('0');
      await onDataChanged();
      onToast('تمت إضافة الزبون لدفتر الحسابات', 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة الزبون', 'error');
    }
  };

  const handlePayDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      onToast('أدخل مبلغ تسديد صحيح', 'error');
      return;
    }
    try {
      await api.recordDebtPayment({
        customer_id: payingCustomer.id,
        amount: amt,
        payment_method: payMethod,
        notes: payNotes.trim(),
        created_by: cashierName,
      });
      setPayingCustomer(null);
      setPayAmount('');
      setPayNotes('');
      await onDataChanged();
      onToast(`تم تسجيل دفعة بقيمة ${fmtMoney(amt, currency)} لـ ${payingCustomer.name}`, 'success');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر تسجيل التسديد', 'error');
    }
  };

  const openStatement = async (c: Customer) => {
    try {
      const data = await api.getCustomerStatement(c.id);
      setStatement(data);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'تعذر فتح كشف الحساب', 'error');
    }
  };

  const sendWhatsAppReminder = (c: Customer) => {
    const cleanPhone = c.phone.replace(/[^\d]/g, '');
    const intl = cleanPhone.startsWith('0') ? `218${cleanPhone.slice(1)}` : cleanPhone;
    const msg = `السلام عليكم أستاذ ${c.name}، تحية طيبة من ${cafeName}. نود تذكيركم بأن رصيد حسابكم الحالي هو ${fmtMoney(c.balance, currency)}. نسعد دائماً بزيارتكم ☕`;
    const url = `https://wa.me/${intl}?text=${encodeURIComponent(msg)}`;
    api.openExternalUrl(url);
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1C130E] dark:text-[#FAF6F0] flex items-center gap-2">
            <BookUser className="w-6 h-6 text-[#C87D2F]" />
            <span>دفتر الديون والزبائن (على الحساب)</span>
          </h1>
          <p className="text-sm text-[#5C3418] dark:text-[#D3B08A]">
            تابع حسابات الزبائن الدائمين، سجّل الدفعات الجزئية أو الكاملة، وتابع كشف حساب كل زبون
          </p>
        </div>

        <div className="px-5 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-left">
          <div className="text-xs font-bold text-amber-800 dark:text-amber-300">إجمالي الديون المستحقة للكافي</div>
          <div className="text-2xl font-black text-amber-900 dark:text-amber-200 tabular-nums">
            {fmtMoney(totalDebt, currency)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 overflow-hidden">
        {/* Add customer */}
        <form
          onSubmit={handleAddCustomer}
          className="p-5 rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] space-y-3.5 shadow-sm overflow-y-auto"
        >
          <h2 className="font-black text-base flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#C87D2F]" /> إضافة زبون جديد
          </h2>
          <div>
            <label className="block text-xs font-bold mb-1">اسم الزبون *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: محمد الفيتوري"
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">رقم الهاتف (اختياري)</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="091-XXXXXXX"
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">سقف الدين المسموح ({currency} — 0 = بدون حد)</label>
            <input
              type="number"
              min="0"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">ملاحظات</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: صاحب المحل المجاور..."
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] dark:bg-[#1A110C] border border-[#D3B08A] dark:border-[#4A3528] text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#C87D2F] hover:bg-[#B06620] text-white font-black text-sm shadow transition"
          >
            إضافة الزبون
          </button>
        </form>

        {/* Customers list */}
        <div className="lg:col-span-2 overflow-auto rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20]">
          <table className="w-full text-right border-collapse">
            <thead className="sticky top-0 bg-[#2D1D14] text-white text-xs">
              <tr>
                <th className="py-3 px-4">الزبون</th>
                <th className="py-3 px-3">الهاتف</th>
                <th className="py-3 px-3">الدين الحالي</th>
                <th className="py-3 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A] text-sm">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-[#8F4E17]/70 font-bold">
                    لا يوجد زبائن مسجلون بعد
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF6F0] dark:hover:bg-[#2A1D16]">
                    <td className="py-3 px-4">
                      <div className="font-extrabold">{c.name}</div>
                      {c.notes && <div className="text-xs opacity-70">{c.notes}</div>}
                    </td>
                    <td className="py-3 px-3 text-xs font-bold tabular-nums">
                      {c.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 opacity-60" /> {c.phone}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg font-black tabular-nums text-xs ${
                          c.balance > 0
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {fmtMoney(c.balance, currency)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {c.balance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingCustomer(c);
                              setPayAmount(String(c.balance));
                            }}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Banknote className="w-3.5 h-3.5" /> تسديد
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openStatement(c)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#FAF6F0] dark:bg-[#2D1D14] hover:bg-[#C87D2F] hover:text-white transition"
                        >
                          <FileText className="w-3.5 h-3.5" /> كشف
                        </button>
                        {c.phone && c.balance > 0 && (
                          <button
                            type="button"
                            onClick={() => sendWhatsAppReminder(c)}
                            className="p-1.5 rounded-lg bg-green-100 text-green-700 hover:bg-green-600 hover:text-white transition"
                            title="تذكير عبر واتساب"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                        )}
                        {c.balance <= 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`حذف الزبون "${c.name}"؟`)) return;
                              try {
                                await api.deleteCustomer(c.id);
                                await onDataChanged();
                              } catch (err: unknown) {
                                onToast(err instanceof Error ? err.message : 'تعذر الحذف', 'error');
                              }
                            }}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* Debt Payment Modal */}
      {payingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handlePayDebt}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">تسديد دين — {payingCustomer.name}</h3>
              <button type="button" onClick={() => setPayingCustomer(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-sm font-bold flex justify-between">
              <span>إجمالي الدين الحالي:</span>
              <span className="font-black tabular-nums">{fmtMoney(payingCustomer.balance, currency)}</span>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">المبلغ المدفوع ({currency})</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max={payingCustomer.balance}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#D3B08A] bg-[#FAF6F0] dark:bg-[#1A110C] font-black text-lg tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayMethod('cash')}
                className={`py-2 rounded-xl text-xs font-extrabold border ${
                  payMethod === 'cash' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-[#D3B08A]'
                }`}
              >
                كاش (يدخل للدرج)
              </button>
              <button
                type="button"
                onClick={() => setPayMethod('card')}
                className={`py-2 rounded-xl text-xs font-extrabold border ${
                  payMethod === 'card' ? 'bg-sky-600 text-white border-sky-600' : 'border-[#D3B08A]'
                }`}
              >
                تحويل / بطاقة
              </button>
            </div>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="ملاحظة (اختياري)..."
              className="w-full px-3 py-2 rounded-xl border border-[#D3B08A] bg-[#FAF6F0] dark:bg-[#1A110C] text-xs"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm"
            >
              تأكيد استلام الدفعة
            </button>
          </form>
        </div>
      )}

      {/* Statement Modal */}
      {statement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#231812] border border-[#E5D1B8] dark:border-[#3D2B20] overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-[#2D1D14] text-white flex items-center justify-between">
              <div>
                <h3 className="font-black text-lg">كشف حساب — {statement.customer.name}</h3>
                <div className="text-xs text-[#E5D1B8]">
                  الرصيد المتبقي: {fmtMoney(statement.customer.balance, currency)}
                </div>
              </div>
              <button type="button" onClick={() => setStatement(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5">
              <div>
                <h4 className="font-extrabold text-sm mb-2">الفواتير المسجلة ({statement.orders.length})</h4>
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#FAF6F0] dark:bg-[#1A110C]">
                    <tr>
                      <th className="py-2 px-2">الفاتورة</th>
                      <th className="py-2 px-2">التاريخ</th>
                      <th className="py-2 px-2">الدفع</th>
                      <th className="py-2 px-2">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                    {statement.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2 px-2 font-bold">{o.invoice_no}</td>
                        <td className="py-2 px-2 tabular-nums">{fmtDateTime(o.created_at)}</td>
                        <td className="py-2 px-2">{o.payment_method === 'credit' ? 'آجل (دين)' : 'مدفوع'}</td>
                        <td className="py-2 px-2 font-black tabular-nums">{fmtMoney(o.total, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h4 className="font-extrabold text-sm mb-2">الدفعات والتسديدات ({statement.payments.length})</h4>
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#FAF6F0] dark:bg-[#1A110C]">
                    <tr>
                      <th className="py-2 px-2">التاريخ</th>
                      <th className="py-2 px-2">الطريقة</th>
                      <th className="py-2 px-2">المبلغ</th>
                      <th className="py-2 px-2">ملاحظة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E8DA] dark:divide-[#34241A]">
                    {statement.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-2 tabular-nums">{fmtDateTime(p.created_at)}</td>
                        <td className="py-2 px-2">{p.payment_method === 'cash' ? 'كاش' : 'بطاقة/تحويل'}</td>
                        <td className="py-2 px-2 font-black text-emerald-700 tabular-nums">
                          {fmtMoney(p.amount, currency)}
                        </td>
                        <td className="py-2 px-2">{p.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n: unknown, currency = 'د.ل'): string {
  const num = Number(n || 0);
  return `${num.toFixed(2)} ${currency}`;
}

export function buildCustomerReceiptHtml(
  order: Record<string, unknown>,
  settings: Record<string, unknown>
): string {
  const is58 = settings.receipt_width === '58mm';
  const printWidth = is58 ? '48mm' : '72mm';
  const currency = String(settings.currency || 'د.ل');
  const cafeName = String(settings.cafe_name || 'كافي الخط');
  const phone = String(settings.cafe_phone || '');
  const address = String(settings.cafe_address || '');
  const footer = String(settings.receipt_footer || 'أهلاً بكم في كافي الخط — نتشرف بزيارتكم دائماً');
  const items = (order.items as Array<Record<string, unknown>>) || [];

  const payLabel =
    order.payment_method === 'cash'
      ? 'كاش (نقدي)'
      : order.payment_method === 'card'
        ? 'بطاقة / مصرفي'
        : 'على الحساب (آجل)';

  const orderTypeLabel =
    order.order_type === 'dine_in' && order.table_no ? `طاولة رقم ${order.table_no}` : 'سفري (تيك أواي)';

  const rowsHtml = items
    .map(
      (item) => `
      <tr>
        <td class="name">
          <div>${esc(item.product_name)}</div>
          ${item.notes ? `<div class="note">• ${esc(item.notes)}</div>` : ''}
        </td>
        <td class="qty">${esc(item.qty)}</td>
        <td class="price">${Number(item.line_total || 0).toFixed(2)}</td>
      </tr>
    `
    )
    .join('');

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    width: 100%;
    margin: 0;
    padding: 0;
    background: #fff;
  }
  body {
    padding: 6px 6px 14px;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #000;
    font-size: ${is58 ? '11px' : '12.5px'};
    line-height: 1.45;
  }
  .center { text-align: center; }
  .brand { font-size: ${is58 ? '16px' : '19px'}; font-weight: 900; margin-bottom: 2px; }
  .sub { font-size: 10px; color: #333; }
  .divider { border-top: 1px dashed #000; margin: 7px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 11px; margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin: 4px 0; }
  th { border-bottom: 1px solid #000; text-align: right; font-size: 11px; padding: 3px 0; }
  td { padding: 4px 0; vertical-align: top; border-bottom: 1px dotted #ccc; }
  td.qty, th.qty { text-align: center; width: 32px; font-weight: 700; }
  td.price, th.price { text-align: left; width: 58px; font-weight: 700; }
  .note { font-size: 10px; color: #444; }
  .totals .row { display: flex; justify-content: space-between; margin: 2px 0; }
  .totals .grand { font-size: 15px; font-weight: 900; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 5px 0; margin: 5px 0; }
  .badge { display: inline-block; border: 1px solid #000; padding: 2px 8px; font-weight: 700; border-radius: 4px; margin-top: 4px; }
  .footer { text-align: center; font-size: 11px; margin-top: 8px; font-weight: 600; }
</style>
</head>
<body>
  <div class="center">
    <div class="brand">☕ ${esc(cafeName)}</div>
    ${address ? `<div class="sub">${esc(address)}</div>` : ''}
    ${phone ? `<div class="sub">هاتف: ${esc(phone)}</div>` : ''}
    <div class="badge">${esc(orderTypeLabel)}</div>
  </div>
  <div class="divider"></div>
  <div class="meta"><span>فاتورة:</span><strong>${esc(order.invoice_no)}</strong></div>
  <div class="meta"><span>التاريخ:</span><span>${esc(order.created_at)}</span></div>
  <div class="meta"><span>الكاشير:</span><span>${esc(order.cashier_name)}</span></div>
  ${order.customer_name ? `<div class="meta"><span>الزبون:</span><strong>${esc(order.customer_name)}</strong></div>` : ''}
  <div class="divider"></div>
  <table>
    <thead>
      <tr>
        <th>الصنف</th>
        <th class="qty">ك</th>
        <th class="price">السعر</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>المجموع الفرعي:</span><span>${fmt(order.subtotal, currency)}</span></div>
    ${Number(order.discount_amount || 0) > 0 ? `<div class="row"><span>الخصم:</span><span>- ${fmt(order.discount_amount, currency)}</span></div>` : ''}
    <div class="row grand"><span>الإجمالي:</span><span>${fmt(order.total, currency)}</span></div>
    <div class="row"><span>طريقة الدفع:</span><strong>${esc(payLabel)}</strong></div>
    ${order.payment_method === 'cash' ? `<div class="row"><span>المدفوع:</span><span>${fmt(order.amount_paid, currency)}</span></div>` : ''}
    ${order.payment_method === 'cash' && Number(order.change_amount || 0) > 0 ? `<div class="row"><span>الباقي:</span><strong>${fmt(order.change_amount, currency)}</strong></div>` : ''}
  </div>
  ${order.notes ? `<div class="divider"></div><div class="sub">ملاحظة: ${esc(order.notes)}</div>` : ''}
  <div class="divider"></div>
  <div class="footer">${esc(footer)}</div>
</body>
</html>`;
}

export function buildKitchenTicketHtml(
  order: Record<string, unknown>,
  settings: Record<string, unknown>
): string {
  const printWidth = settings.receipt_width === '58mm' ? '48mm' : '72mm';
  const cafeName = String(settings.cafe_name || 'كافي الخط');
  const items = (order.items as Array<Record<string, unknown>>) || [];
  const label =
    order.order_type === 'dine_in' && order.table_no ? `طاولة رقم ${order.table_no}` : 'سفري (تيك أواي)';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { width: 100%; margin: 0; padding: 0; background: #fff; }
  body {
    padding: 6px 6px 14px;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #000;
    font-size: 13px;
  }
  .head { text-align: center; border: 2px solid #000; padding: 6px; margin-bottom: 8px; }
  .head h2 { margin: 0; font-size: 16px; }
  .head .type { font-size: 18px; font-weight: 900; margin-top: 3px; }
  .meta { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 6px; }
  .item { border-bottom: 1px dashed #000; padding: 6px 0; }
  .item-row { display: flex; justify-content: space-between; font-size: 15px; font-weight: 800; }
  .item-note { font-size: 12px; font-weight: 700; margin-top: 2px; background: #eee; padding: 2px 5px; }
</style>
</head>
<body>
  <div class="head">
    <h2>تذكرة التحضير — ${esc(cafeName)}</h2>
    <div class="type">${esc(label)}</div>
  </div>
  <div class="meta"><span>#${esc(order.invoice_no || 'طلب جاري')}</span><span>${esc(order.created_at || '')}</span></div>
  ${items
    .map(
      (i) => `
    <div class="item">
      <div class="item-row">
        <span>${esc(i.product_name)}</span>
        <span>× ${esc(i.qty)}</span>
      </div>
      ${i.notes ? `<div class="item-note">ملاحظة: ${esc(i.notes)}</div>` : ''}
    </div>`
    )
    .join('')}
  ${order.notes ? `<div class="item-note" style="margin-top:8px;">ملاحظة عامة: ${esc(order.notes)}</div>` : ''}
</body>
</html>`;
}

export function buildShiftClosingHtml(
  shift: Record<string, unknown>,
  settings: Record<string, unknown>
): string {
  const currency = String(settings.currency || 'د.ل');
  const cafeName = String(settings.cafe_name || 'كافي الخط');
  const netProfit = Number(shift.net_profit || 0);
  const statusLabel = netProfit > 0 ? 'رابح ✓' : netProfit < 0 ? 'خاسر ✕' : 'متعادل';
  const statusColor = netProfit > 0 ? '#15803d' : netProfit < 0 ? '#b91c1c' : '#444';
  const diff = Number(shift.cash_difference || 0);
  const diffLabel = diff === 0 ? 'متطابق تماماً' : diff > 0 ? `فائض +${diff.toFixed(2)}` : `عجز ${diff.toFixed(2)}`;
  const categories = (shift.categories as Array<Record<string, unknown>>) || [];
  const topProducts = (shift.top_products as Array<Record<string, unknown>>) || [];
  const cashiers = (shift.cashiers as Array<Record<string, unknown>>) || [];
  const expenses = (shift.expenses as Array<Record<string, unknown>>) || [];

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif; color: #1c130e; margin: 0; font-size: 12px; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2d1d14; padding-bottom: 10px; margin-bottom: 14px; }
  .header h1 { margin: 0; font-size: 22px; color: #2d1d14; }
  .result-box { border: 2px solid ${statusColor}; background: ${netProfit >= 0 ? '#f0fdf4' : '#fef2f2'}; padding: 12px 16px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
  .result-val { font-size: 24px; font-weight: 900; color: ${statusColor}; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .card { border: 1px solid #ddd; border-radius: 8px; padding: 10px; background: #faf6f0; }
  .card .lbl { font-size: 11px; color: #666; }
  .card .val { font-size: 16px; font-weight: 800; margin-top: 3px; }
  .sec-title { font-size: 14px; font-weight: 800; background: #2d1d14; color: #fff; padding: 5px 10px; border-radius: 6px; margin: 14px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th, td { border: 1px solid #e5d1b8; padding: 6px 8px; text-align: right; }
  th { background: #f2e8da; font-weight: 800; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>☕ ${esc(cafeName)} — تقرير تقفيلة اليوم (Z-Report)</h1>
      <div>رقم الوردية: #${esc(shift.id)} | فتح: ${esc(shift.opened_at)} | إغلاق: ${esc(shift.closed_at || 'وردية مفتوحة')}</div>
    </div>
    <div style="text-align:left">
      <div>المسؤول: <strong>${esc(shift.closed_by || shift.opened_by)}</strong></div>
      <div>عدد الفواتير: <strong>${esc(shift.orders_count)}</strong> (ملغاة: ${esc(shift.voided_count)})</div>
    </div>
  </div>

  <div class="result-box">
    <div>
      <div style="font-size:15px;font-weight:800;">صافي النتيجة اليومية (${statusLabel})</div>
      <div style="color:#555;">إجمالي المبيعات (${fmt(shift.total_sales, currency)}) − تكلفة الجملة (${fmt(shift.total_cost, currency)}) − المصاريف (${fmt(shift.total_expenses, currency)})</div>
    </div>
    <div class="result-val">${netProfit >= 0 ? '+' : ''}${fmt(netProfit, currency)}</div>
  </div>

  <div class="grid">
    <div class="card"><div class="lbl">إجمالي المبيعات</div><div class="val">${fmt(shift.total_sales, currency)}</div></div>
    <div class="card"><div class="lbl">تكلفة البضاعة (الجملة)</div><div class="val">${fmt(shift.total_cost, currency)}</div></div>
    <div class="card"><div class="lbl">إجمالي المصاريف</div><div class="val">${fmt(shift.total_expenses, currency)}</div></div>
    <div class="card"><div class="lbl">الخصومات</div><div class="val">${fmt(shift.total_discounts, currency)}</div></div>
  </div>

  <div class="two-col">
    <div>
      <div class="sec-title">تفصيل طرق الدفع</div>
      <table>
        <tr><td>مبيعات الكاش</td><td><strong>${fmt(shift.cash_sales, currency)}</strong></td></tr>
        <tr><td>مبيعات البطاقة / المصرفي</td><td><strong>${fmt(shift.card_sales, currency)}</strong></td></tr>
        <tr><td>مبيعات على الحساب (دين)</td><td><strong>${fmt(shift.credit_sales, currency)}</strong></td></tr>
        <tr><td>تحصيلات ديون سابقة (كاش)</td><td><strong>${fmt(shift.debt_payments_cash, currency)}</strong></td></tr>
      </table>
    </div>
    <div>
      <div class="sec-title">جرد ومطابقة الدرج</div>
      <table>
        <tr><td>رصيد بداية الوردية</td><td>${fmt(shift.opening_cash, currency)}</td></tr>
        <tr><td>المصاريف المسحوبة من الدرج</td><td>- ${fmt(shift.cash_expenses, currency)}</td></tr>
        <tr><td>المتوقع في الدرج</td><td><strong>${fmt(shift.expected_cash, currency)}</strong></td></tr>
        <tr><td>المعدود الفعلي في الدرج</td><td><strong>${shift.closing_cash_counted !== null ? fmt(shift.closing_cash_counted, currency) : 'غير محدد'}</strong></td></tr>
        <tr><td>الفرق (فائض / عجز)</td><td><strong>${esc(diffLabel)} ${currency}</strong></td></tr>
      </table>
    </div>
  </div>

  ${cashiers.length ? `
  <div class="sec-title">ملخص مبيعات كل عامل (لتسليم العهدة والدرج)</div>
  <table>
    <thead><tr><th>العامل</th><th>رقم الهاتف</th><th>الفواتير</th><th>كاش</th><th>بطاقة/مصرف</th><th>آجل</th><th>الإجمالي</th></tr></thead>
    <tbody>
      ${cashiers.map((c) => `<tr><td><strong>${esc(c.cashier_name)}</strong></td><td>${esc(c.cashier_phone || '-')}</td><td>${esc(c.orders_count)}</td><td><strong>${fmt(c.cash_sales, currency)}</strong></td><td>${fmt(c.card_sales, currency)}</td><td>${fmt(c.credit_sales, currency)}</td><td><strong>${fmt(c.total_sales, currency)}</strong></td></tr>`).join('')}
    </tbody>
  </table>` : ''}

  <div class="sec-title">المبيعات والأرباح حسب القسم</div>
  <table>
    <thead><tr><th>القسم</th><th>الكمية</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th></tr></thead>
    <tbody>
      ${categories.length ? categories.map((c) => `<tr><td>${esc(c.category_name)}</td><td>${esc(c.qty)}</td><td>${fmt(c.revenue, currency)}</td><td>${fmt(c.cost, currency)}</td><td><strong>${fmt(c.profit, currency)}</strong></td></tr>`).join('') : '<tr><td colspan="5" style="text-align:center">لا توجد مبيعات</td></tr>'}
    </tbody>
  </table>

  <div class="sec-title">أكثر الأصناف مبيعاً</div>
  <table>
    <thead><tr><th>الصنف</th><th>القسم</th><th>الكمية</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th></tr></thead>
    <tbody>
      ${topProducts.length ? topProducts.map((p) => `<tr><td>${esc(p.product_name)}</td><td>${esc(p.category_name)}</td><td>${esc(p.qty)}</td><td>${fmt(p.revenue, currency)}</td><td>${fmt(p.cost, currency)}</td><td><strong>${fmt(p.profit, currency)}</strong></td></tr>`).join('') : '<tr><td colspan="6" style="text-align:center">لا توجد أصناف</td></tr>'}
    </tbody>
  </table>

  ${expenses.length ? `
  <div class="sec-title">تفصيل المصاريف المسجلة</div>
  <table>
    <thead><tr><th>البند</th><th>التصنيف</th><th>المصدر</th><th>القيمة</th></tr></thead>
    <tbody>
      ${expenses.map((e) => `<tr><td>${esc(e.title)}</td><td>${esc(e.category)}</td><td>${e.payment_source === 'drawer_cash' ? 'من الدرج (كاش)' : 'خارجي'}</td><td>${fmt(e.amount, currency)}</td></tr>`).join('')}
    </tbody>
  </table>` : ''}

  ${shift.notes ? `<div style="margin-top:10px;border:1px solid #ddd;padding:8px;border-radius:6px;"><strong>ملاحظات التقفيلة:</strong> ${esc(shift.notes)}</div>` : ''}
</body>
</html>`;
}

export function buildReturnReceiptHtml(
  ret: Record<string, unknown>,
  settings: Record<string, unknown>
): string {
  const is58 = settings.receipt_width === '58mm';
  const printWidth = is58 ? '48mm' : '72mm';
  const currency = String(settings.currency || 'د.ل');
  const cafeName = String(settings.cafe_name || 'كافي الخط');
  const items = (ret.items as Array<Record<string, unknown>>) || [];
  const payLabel =
    ret.payment_method === 'cash'
      ? 'كاش (نقدي)'
      : ret.payment_method === 'card'
        ? 'بطاقة / مصرفي'
        : 'خصم من الحساب (آجل)';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { width: 100%; margin: 0; padding: 0; background: #fff; }
  body {
    padding: 6px 6px 14px;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #000;
    font-size: ${is58 ? '11px' : '12.5px'};
  }
  .center { text-align: center; }
  .brand { font-size: 17px; font-weight: 900; }
  .tag { display: inline-block; border: 2px solid #000; padding: 2px 10px; font-weight: 900; margin-top: 4px; }
  .divider { border-top: 1px dashed #000; margin: 7px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 11px; margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin: 5px 0; }
  th { border-bottom: 1px solid #000; text-align: right; font-size: 11px; padding: 3px 0; }
  td { padding: 4px 0; border-bottom: 1px dotted #ccc; }
  .grand { display: flex; justify-content: space-between; font-size: 15px; font-weight: 900; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 5px 0; margin: 6px 0; }
</style>
</head>
<body>
  <div class="center">
    <div class="brand">☕ ${esc(cafeName)}</div>
    <div class="tag">إيصال استرجاع</div>
  </div>
  <div class="divider"></div>
  <div class="meta"><span>رقم الاسترجاع:</span><strong>${esc(ret.return_no)}</strong></div>
  <div class="meta"><span>الفاتورة الأصلية:</span><strong>${esc(ret.invoice_no)}</strong></div>
  <div class="meta"><span>التاريخ:</span><span>${esc(ret.created_at)}</span></div>
  <div class="meta"><span>المسؤول:</span><span>${esc(ret.cashier_name)}</span></div>
  <div class="divider"></div>
  <table>
    <thead><tr><th>الصنف المسترجع</th><th style="text-align:center">ك</th><th style="text-align:left">المبلغ</th></tr></thead>
    <tbody>
      ${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td style="text-align:center;font-weight:700">${esc(i.qty)}</td><td style="text-align:left;font-weight:700">${Number(i.line_refund || 0).toFixed(2)}</td></tr>`).join('')}
    </tbody>
  </table>
  <div class="grand"><span>إجمالي المبلغ المسترجع:</span><span>${fmt(ret.total_refund, currency)}</span></div>
  <div class="meta"><span>طريقة الاسترجاع:</span><strong>${esc(payLabel)}</strong></div>
  ${ret.reason ? `<div class="meta"><span>السبب:</span><span>${esc(ret.reason)}</span></div>` : ''}
</body>
</html>`;
}

export function buildWorkerShiftSlipHtml(
  movement: Record<string, unknown>,
  settings: Record<string, unknown>
): string {
  const is58 = settings.receipt_width === '58mm';
  const printWidth = is58 ? '48mm' : '72mm';
  const currency = String(settings.currency || 'د.ل');
  const cafeName = String(settings.cafe_name || 'كافي الخط');
  const items = (movement.items_sold as Array<Record<string, unknown>>) || [];

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { width: 100%; margin: 0; padding: 0; background: #fff; }
  body {
    padding: 6px 6px 14px;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #000;
    font-size: ${is58 ? '11px' : '12.5px'};
  }
  .center { text-align: center; }
  .brand { font-size: 17px; font-weight: 900; }
  .tag { display: inline-block; border: 2px solid #000; padding: 2px 10px; font-weight: 900; margin-top: 4px; }
  .divider { border-top: 1px dashed #000; margin: 7px 0; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; font-size: 11px; }
  .grand { display: flex; justify-content: space-between; font-size: 15px; font-weight: 900; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 5px 0; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; margin: 4px 0; font-size: 11px; }
  th { border-bottom: 1px solid #000; text-align: right; padding: 3px 0; }
  td { padding: 3px 0; border-bottom: 1px dotted #ccc; }
</style>
</head>
<body>
  <div class="center">
    <div class="brand">☕ ${esc(cafeName)}</div>
    <div class="tag">ملخص إنهاء التوكة</div>
  </div>
  <div class="divider"></div>
  <div class="row"><span>الحساب:</span><strong>${esc(movement.scope_label)}</strong></div>
  <div class="row"><span>وقت الطباعة:</span><span>${esc(new Date().toLocaleString('ar-LY'))}</span></div>
  <div class="row"><span>عدد الفواتير:</span><strong>${esc(movement.orders_count)}</strong></div>
  <div class="divider"></div>
  <div class="row"><span>إجمالي المبيعات:</span><span>${fmt(movement.gross_sales, currency)}</span></div>
  <div class="row"><span>الاسترجاعات (${esc(movement.returns_count)}):</span><span>- ${fmt(movement.total_returns, currency)}</span></div>
  <div class="row"><span>صافي المبيعات:</span><strong>${fmt(movement.net_sales, currency)}</strong></div>
  <div class="divider"></div>
  <div class="grand"><span>صافي الكاش للتسليم:</span><span>${fmt(movement.net_cash, currency)}</span></div>
  <div class="row"><span>بطاقة / مصرف:</span><span>${fmt(movement.net_card, currency)}</span></div>
  <div class="row"><span>على الحساب:</span><span>${fmt(movement.net_credit, currency)}</span></div>
  ${
    items.length
      ? `<div class="divider"></div>
      <table>
        <thead><tr><th>الصنف</th><th style="text-align:center">صافي ك</th><th style="text-align:left">القيمة</th></tr></thead>
        <tbody>
          ${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td style="text-align:center;font-weight:700">${esc(i.net_qty)}</td><td style="text-align:left;font-weight:700">${Number(i.net_revenue || 0).toFixed(2)}</td></tr>`).join('')}
        </tbody>
      </table>`
      : ''
  }
</body>
</html>`;
}

export function buildTestReceiptHtml(
  settings: Record<string, unknown>,
  printerName: string
): string {
  const width = settings.receipt_width === '58mm' ? '58mm' : '80mm';
  const printWidth = width === '58mm' ? '48mm' : '72mm';
  const cafeName = String(settings.cafe_name || 'كافي الخط');
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { width: 100%; margin: 0; padding: 0; background: #fff; }
  body {
    padding: 8px 6px 14px;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #000;
    font-size: 12.5px;
    text-align: center;
  }
  .brand { font-size: 18px; font-weight: 900; }
  .box { border: 2px solid #000; padding: 8px; margin: 8px 0; font-weight: 800; }
  .divider { border-top: 1px dashed #000; margin: 8px 0; }
  .small { font-size: 11px; }
</style>
</head>
<body>
  <div class="brand">☕ ${esc(cafeName)}</div>
  <div class="box">اختبار الطابعة ناجح ✓</div>
  <div class="small">الطابعة: <strong>${esc(printerName || 'الطابعة الافتراضية للنظام')}</strong></div>
  <div class="small">مقاس الورق: <strong>${esc(width)}</strong></div>
  <div class="divider"></div>
  <div class="small">${esc(new Date().toLocaleString('ar-LY'))}</div>
  <div class="small" style="margin-top:6px;font-weight:700;">منظومة كافي الخط جاهزة للطباعة الفورية</div>
</body>
</html>`;
}

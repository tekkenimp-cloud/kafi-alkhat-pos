import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { CafeDatabase } = require('../dist-electron/db/database.js');
const {
  buildCustomerReceiptHtml,
  buildKitchenTicketHtml,
  buildReturnReceiptHtml,
  buildShiftClosingHtml,
  buildTestReceiptHtml,
} = require('../dist-electron/services/printTemplates.js');

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kafi-alkhat-test-'));
  console.log('Testing DB in:', tmpDir);

  const db = new CafeDatabase(tmpDir);
  await db.init();

  try {
    // 1. Verify default settings & café name
    const settings = db.getSettings();
    assert.equal(settings.cafe_name, 'كافي الخط');
    assert.equal(settings.currency, 'د.ل');

    // 2. Verify all 7 categories
    const cats = db.listCategories();
    assert.equal(cats.length, 7, 'Expected 7 initial categories');
    const catNames = cats.map((c) => c.name);
    for (const expected of [
      'المشروبات الساخنة',
      'السندوتشات',
      'العصائر الطبيعية',
      'المشروبات الباردة',
      'إضافات',
      'حلو',
      'عصائر رمضان',
    ]) {
      assert.ok(catNames.includes(expected), `Missing category: ${expected}`);
    }

    // 3. Verify all 35 menu items & exact prices
    const products = db.listProducts();
    assert.equal(products.length, 35, `Expected 35 initial products, got ${products.length}`);

    const priceChecks = {
      'مكياطة': 3,
      'مكياطة كسارة': 3.5,
      'مكياطة دبل': 6,
      'سبسيال': 6,
      'قهوة عربية كبيرة': 5,
      'قهوة عربية صغيرة': 4,
      'سنترا صغيرة': 8,
      'سنترا كبيرة': 12,
      'نسكويك': 5,
      'نسكافي صغير': 5,
      'نسكافي كبير': 6,
      'نسكافي محلاة': 7,
      'شاهي تونسي': 3,
      'كابتشينو عصرة': 7,
      'كابتشينو إيطالي': 8,
      'قلايا لحم': 9,
      'مفروم': 7,
      'تن بالخلطة': 5,
      'دحي جبنة': 5,
      'كبدة وطني': 12,
      'شاورما قرل عادي': 7,
      'شاورما قرل تورتيلا': 10,
      'مانجا': 7,
      'مانجا حليب': 8,
      'فراولة': 6,
      'فروبي': 8,
      'سنتوب': 1,
      'مشروب غازي كبير': 4,
      'مشروب غازي صغير': 3,
      'عصير الندى': 6,
      'سنتوب بالحليب': 3,
      'بوم بوم': 6,
      'مكس فلاي': 6,
      'ريدبول': 14,
      'ماء': 1,
    };
    const byName = new Map(products.map((p) => [p.name, p]));
    for (const [name, expectedPrice] of Object.entries(priceChecks)) {
      const found = byName.get(name);
      assert.ok(found, `Missing menu item: ${name}`);
      assert.equal(found.price, expectedPrice, `Wrong price for ${name}: ${found.price} != ${expectedPrice}`);
    }

    // 4. Add a new product with wholesale cost & stock tracking
    const newSweet = db.saveProduct({
      category_id: 'sweets',
      name: 'تشيز كيك كراميل',
      price: 15,
      cost_price: 8,
      track_stock: true,
      stock_qty: 10,
      low_stock_threshold: 2,
      icon: '🍰',
    });
    assert.equal(newSweet.price, 15);
    assert.equal(newSweet.cost_price, 8);

    // 5. Bulk update wholesale cost on مكياطة and قلايا لحم
    const makiata = byName.get('مكياطة');
    const qalaya = byName.get('قلايا لحم');
    db.bulkUpdateProductCosts([
      { id: makiata.id, cost_price: 1.2 },
      { id: qalaya.id, cost_price: 5.5 },
    ]);

    // 6. Opening cash float = 100 LYD
    db.updateOpeningCash(100);

    // 7. Create Cash Order (2x مكياطة @3 = 6 + 1x تشيز كيك @15 = 15 => total 21, cost = 2.4 + 8 = 10.4)
    const cashOrder = db.createOrder({
      order_type: 'dine_in',
      table_no: 3,
      payment_method: 'cash',
      amount_paid: 50,
      items: [
        {
          product_id: makiata.id,
          product_name: makiata.name,
          category_id: makiata.category_id,
          category_name: 'المشروبات الساخنة',
          qty: 2,
          unit_price: 3,
          unit_cost: 1.2,
          notes: 'سكر وسط',
        },
        {
          product_id: newSweet.id,
          product_name: newSweet.name,
          category_id: 'sweets',
          category_name: 'حلو',
          qty: 1,
          unit_price: 15,
          unit_cost: 8,
        },
      ],
    });
    assert.equal(cashOrder.total, 21);
    assert.equal(cashOrder.total_cost, 10.4);
    assert.equal(cashOrder.profit, 10.6);
    assert.equal(cashOrder.change_amount, 29);

    // Verify stock decremented from 10 to 9
    const afterStock = db.listProducts().find((p) => p.id === newSweet.id);
    assert.equal(afterStock.stock_qty, 9);

    // 8. Create Customer & Credit Order (2x قلايا لحم @9 = 18, cost = 11)
    const cust = db.saveCustomer({ name: 'أحمد الليبي', phone: '0911234567' });
    const creditOrder = db.createOrder({
      order_type: 'takeaway',
      customer_id: cust.id,
      payment_method: 'credit',
      items: [
        {
          product_id: qalaya.id,
          product_name: qalaya.name,
          category_id: qalaya.category_id,
          category_name: 'السندوتشات',
          qty: 2,
          unit_price: 9,
          unit_cost: 5.5,
        },
      ],
    });
    assert.equal(creditOrder.total, 18);
    const custAfter = db.listCustomers().find((c) => c.id === cust.id);
    assert.equal(custAfter.balance, 18);

    // 9. Customer pays 10 LYD in cash toward debt
    db.recordDebtPayment({ customer_id: cust.id, amount: 10, payment_method: 'cash', notes: 'دفعة أولى' });
    assert.equal(db.listCustomers().find((c) => c.id === cust.id).balance, 8);

    // 10. Log Daily Expense: 5 LYD from drawer cash
    db.createExpense({
      category: 'مشتريات ومواد خام',
      title: 'شراء حليب',
      amount: 5,
      payment_source: 'drawer_cash',
    });

    // 11. Verify Active Shift Closing Summary ("تقفيلة اليوم")
    // Sales = 21 + 18 = 39
    // Cost = 10.4 + 11 = 21.4
    // Expenses = 5
    // Net Profit = 39 - 21.4 - 5 = 12.6
    // Expected Cash = 100 (opening) + 21 (cash sales) + 10 (debt cash payment) - 5 (drawer expense) = 126
    const shift = db.getActiveShiftSummary();
    assert.equal(shift.total_sales, 39);
    assert.equal(shift.total_cost, 21.4);
    assert.equal(shift.total_expenses, 5);
    assert.equal(shift.net_profit, 12.6);
    assert.equal(shift.expected_cash, 126);

    // 12. Close shift with counted cash = 125 (-1 shortage)
    const { closedShift, newShift } = db.closeActiveShift({
      closing_cash_counted: 125,
      notes: 'تقفيلة تجريبية',
      next_opening_cash: 50,
    });
    assert.equal(closedShift.cash_difference, -1);
    assert.equal(newShift.opening_cash, 50);
    assert.equal(db.listClosedShifts().length, 1);

    // 13. Verify Void Order restores stock
    const voidTarget = db.createOrder({
      order_type: 'takeaway',
      payment_method: 'cash',
      items: [
        {
          product_id: newSweet.id,
          product_name: newSweet.name,
          category_id: 'sweets',
          category_name: 'حلو',
          qty: 2,
          unit_price: 15,
          unit_cost: 8,
        },
      ],
    });
    assert.equal(db.listProducts().find((p) => p.id === newSweet.id).stock_qty, 7);
    db.voidOrder(voidTarget.id, 'تراجع الزبون');
    assert.equal(db.listProducts().find((p) => p.id === newSweet.id).stock_qty, 9);

    // 14. Verify Print HTML templates & CSV export
    const receiptHtml = buildCustomerReceiptHtml(cashOrder, settings);
    assert.ok(receiptHtml.includes('كافي الخط') && receiptHtml.includes('مكياطة'));
    const kitchenHtml = buildKitchenTicketHtml(cashOrder, settings);
    assert.ok(kitchenHtml.includes('تذكرة التحضير') && kitchenHtml.includes('سكر وسط'));
    const closingHtml = buildShiftClosingHtml(closedShift, settings);
    assert.ok(closingHtml.includes('تقرير تقفيلة اليوم') && closingHtml.includes('رابح'));
    const csv = db.exportOrdersCsv('2020-01-01', '2030-12-31');
    assert.ok(csv.includes('رقم الفاتورة') && csv.includes(cashOrder.invoice_no));

    // 15. Verify v1.2.0 Multi-User Auth (Admin PIN 1345 w/o '2' + Worker Self-Signup + Per-Worker Permissions)
    assert.equal(db.hasDefaultAdminCredentials(), true);
    const adminLogin = db.loginUser('0910000000', '1345');
    assert.equal(adminLogin.role, 'admin');
    assert.equal(adminLogin.permissions.can_view_closing, true);

    // Wrong PIN must throw
    assert.throws(() => db.loginUser('0910000000', '9999'));

    // Self-register worker with phone + PIN -> starts pending admin approval (active = false)
    const worker1 = db.registerWorkerAccount({ name: 'سالم العامل', phone: '0925551122', pin: '4356' });
    assert.equal(worker1.role, 'cashier');
    assert.equal(worker1.phone, '0925551122');
    assert.equal(worker1.active, false);
    assert.equal('pin' in worker1, false, 'User objects must never expose pin');
    assert.equal(worker1.permissions.can_sell, true);
    assert.equal(worker1.permissions.can_view_movement, true);
    assert.equal(worker1.permissions.can_refund, true);
    assert.equal(worker1.permissions.can_view_closing, false);
    assert.equal(worker1.permissions.can_view_products, false);
    assert.equal(worker1.permissions.can_view_expenses, false);

    // Pending worker cannot log in until approved/activated by admin
    assert.throws(() => db.loginUser('0925551122', '4356'));

    // Admin activates worker1 without resetting their PIN
    db.saveUser({ id: worker1.id, name: worker1.name, phone: worker1.phone, role: 'cashier', active: true });
    assert.equal(db.listUsers().every((u) => !('pin' in u)), true, 'listUsers must never expose pin');

    // Manager toggles a permission on worker1
    const updatedWorker = db.updateUserPermissions(worker1.id, { can_view_expenses: true });
    assert.equal(updatedWorker.permissions.can_view_expenses, true);
    db.updateUserPermissions(worker1.id, { can_view_expenses: false });

    // Duplicate phone registration must throw
    assert.throws(() => db.registerWorkerAccount({ name: 'مكرر', phone: '0925551122', pin: '8888' }));

    // Worker logs in cleanly
    const workerLogin = db.loginUser('0925551122', '4356');
    assert.equal(workerLogin.id, worker1.id);
    assert.equal(workerLogin.role, 'cashier');

    // 16. Verify Worker Sale + Partial Return + Movement Summary + Daily Closing Deduction
    const workerSale = db.createOrder({
      order_type: 'takeaway',
      payment_method: 'cash',
      cashier_id: workerLogin.id,
      cashier_name: workerLogin.name,
      cashier_phone: workerLogin.phone,
      items: [
        {
          product_id: makiata.id,
          product_name: makiata.name,
          category_id: makiata.category_id,
          category_name: 'المشروبات الساخنة',
          qty: 3,
          unit_price: 3,
          unit_cost: 1.2,
        },
        {
          product_id: newSweet.id,
          product_name: newSweet.name,
          category_id: 'sweets',
          category_name: 'حلو',
          qty: 2,
          unit_price: 15,
          unit_cost: 8,
        },
      ],
    });
    // Stock of newSweet went 9 -> 7; sale total = 9 + 30 = 39
    assert.equal(workerSale.total, 39);
    assert.equal(db.listProducts().find((p) => p.id === newSweet.id).stock_qty, 7);

    // Partial return of 1x newSweet (15 LYD)
    const sweetLine = workerSale.items.find((i) => i.product_id === newSweet.id);
    const ret1 = db.createReturn({
      order_id: workerSale.id,
      reason: 'تغيير الطلب',
      cashier_id: workerLogin.id,
      cashier_name: workerLogin.name,
      cashier_phone: workerLogin.phone,
      items: [{ order_item_id: sweetLine.id, qty: 1 }],
    });
    assert.equal(ret1.total_refund, 15);
    assert.equal(db.listProducts().find((p) => p.id === newSweet.id).stock_qty, 8);
    assert.equal(db.getOrder(workerSale.id).status, 'partially_returned');

    // Prevent over-returning remaining qty
    assert.throws(() =>
      db.createReturn({
        order_id: workerSale.id,
        items: [{ order_item_id: sweetLine.id, qty: 2 }],
      })
    );

    // Verify Return Receipt HTML
    const retHtml = buildReturnReceiptHtml(ret1, settings);
    assert.ok(retHtml.includes('إيصال استرجاع') && retHtml.includes('تشيز كيك كراميل'));

    // Verify Worker Movement Summary ("الحركة") -> gross 39, return 15, net cash 24
    const mov = db.getMovementSummary({ cashier_id: workerLogin.id });
    assert.equal(mov.gross_sales, 39);
    assert.equal(mov.total_returns, 15);
    assert.equal(mov.net_sales, 24);
    assert.equal(mov.net_cash, 24);

    // Verify Active Shift Closing deducts the 15 LYD return from total_sales & worker cash!
    // Also verify categories/top_products & analytics include partially_returned orders net of returns
    const activeShiftAfterWorker = db.getActiveShiftSummary();
    assert.equal(activeShiftAfterWorker.total_sales, 24);
    assert.equal(activeShiftAfterWorker.total_returns, 15);
    const catSum = activeShiftAfterWorker.categories.reduce((s, c) => s + Number(c.revenue), 0);
    assert.equal(catSum, 24, 'Shift categories breakdown must match net total_sales for partially_returned orders');
    const workerRow = activeShiftAfterWorker.cashiers.find((c) => c.cashier_phone === '0925551122');
    assert.ok(workerRow, 'Expected worker row in shift cashiers breakdown');
    assert.equal(workerRow.net_cash, 24);

    // 17. Verify security & integrity invariants:
    // a) Cannot void a partially_returned order
    assert.throws(() => db.voidOrder(workerSale.id, 'محاولة إلغاء بعد الاسترجاع'));
    // b) Cannot void an order from a closed shift
    assert.throws(() => db.voidOrder(cashOrder.id, 'محاولة إلغاء وردية مغلقة'));
    // c) createOrder uses authoritative server-side price, rejects qty <= 0, and rejects stock overdraft
    const priceTamperOrder = db.createOrder({
      order_type: 'takeaway',
      payment_method: 'cash',
      items: [
        {
          product_id: makiata.id,
          product_name: makiata.name,
          category_id: makiata.category_id,
          category_name: 'المشروبات الساخنة',
          qty: 1,
          unit_price: 0.01,
          unit_cost: 0,
        },
      ],
    });
    assert.equal(priceTamperOrder.total, 3, 'Server must ignore client unit_price and use products.price');
    assert.throws(() =>
      db.createOrder({
        order_type: 'takeaway',
        payment_method: 'cash',
        items: [{ product_id: makiata.id, product_name: makiata.name, category_id: makiata.category_id, category_name: '', qty: -2, unit_price: 3, unit_cost: 0 }],
      })
    );
    assert.throws(() =>
      db.createOrder({
        order_type: 'takeaway',
        payment_method: 'cash',
        items: [{ product_id: newSweet.id, product_name: newSweet.name, category_id: 'sweets', category_name: 'حلو', qty: 99, unit_price: 15, unit_cost: 8 }],
      })
    );

    // d) Analytics daily_series and categories include partially_returned orders net of returns
    const todayIso = new Date().toISOString().slice(0, 10);
    const analytics = db.getAnalytics('2020-01-01', '2030-12-31');
    const dailyTotal = analytics.daily_series.reduce((s, d) => s + Number(d.sales), 0);
    assert.equal(dailyTotal, analytics.total_sales, `Daily series (${dailyTotal}) must match total_sales (${analytics.total_sales}) for ${todayIso}`);

    // e) Restore rejects corrupt file without harming live DB
    const badBackup = path.join(tmpDir, 'corrupt.sqlite');
    fs.writeFileSync(badBackup, 'not a sqlite file');
    await assert.rejects(() => db.restoreFromFile(badBackup));

    // 19. Verify Printer Settings & Test Receipt HTML (v1.2.2)
    const updatedPrintSettings = db.updateSettings({
      receipt_printer: 'XP-80C',
      kitchen_printer: 'XP-80C-Kitchen',
      silent_print: true,
    });
    assert.equal(updatedPrintSettings.receipt_printer, 'XP-80C');
    assert.equal(updatedPrintSettings.kitchen_printer, 'XP-80C-Kitchen');
    assert.equal(updatedPrintSettings.silent_print, true);
    const testHtml = buildTestReceiptHtml(updatedPrintSettings, 'XP-80C');
    assert.ok(testHtml.includes('اختبار الطابعة ناجح') && testHtml.includes('XP-80C'));

    // 18. Verify Automatic Upgrade Migration of old default admin PIN '1234' -> '1345'
    //     and preservation of custom admin/worker PINs across scrypt upgrade
    const customWorker = db.saveUser({ name: 'عامل مخصص', phone: '0917778899', role: 'cashier', pin: '7890', active: true });
    assert.ok(customWorker.id);
    db.saveUser({ id: adminLogin.id, name: adminLogin.name, phone: '0910000000', role: 'admin', pin: '1234', active: true });
    db.close();
    const dbUpgraded = new CafeDatabase(tmpDir);
    await dbUpgraded.init();
    const migratedAdmin = dbUpgraded.loginUser('0910000000', '1345');
    assert.equal(migratedAdmin.role, 'admin', 'Old default PIN 1234 must auto-migrate to 1345!');
    const customLogin = dbUpgraded.loginUser('0917778899', '7890');
    assert.equal(customLogin.id, customWorker.id, 'Custom PIN must remain unchanged after migration!');
    dbUpgraded.close();

    console.log('✅ ALL 19 VERIFICATION CHECKS PASSED (including v1.2.2 Printer Settings, Silent Print & Test Receipt)!');
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});

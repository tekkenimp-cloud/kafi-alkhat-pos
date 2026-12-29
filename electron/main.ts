import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { CafeDatabase, todayDateStr, UserPermissionsMap } from './db/database';
import {
  buildCustomerReceiptHtml,
  buildKitchenTicketHtml,
  buildReturnReceiptHtml,
  buildShiftClosingHtml,
  buildTestReceiptHtml,
  buildWorkerShiftSlipHtml,
} from './services/printTemplates';
import {
  checkForUpdatesManual,
  configureUpdaterRepo,
  getUpdaterStatus,
  initAutoUpdater,
  quitAndInstallUpdate,
} from './services/updater';

// Stable %APPDATA%\KafiAlKhatPOS directory across all versions & GitHub updates
app.setName('KafiAlKhatPOS');

interface SessionUser {
  id: number;
  name: string;
  phone: string;
  role: 'admin' | 'cashier';
  active: boolean;
  permissions: UserPermissionsMap;
  created_at: string;
}

let mainWindow: BrowserWindow | null = null;
let db: CafeDatabase;
let currentSessionUser: SessionUser | null = null;

const authAttemptTracker = new Map<string, { failures: number; lockedUntil: number }>();
const MAX_AUTH_ATTEMPTS = 5;
const AUTH_LOCKOUT_MS = 60_000;

function assertNotRateLimited(key: string, maxAttempts = MAX_AUTH_ATTEMPTS): void {
  const rec = authAttemptTracker.get(key);
  if (!rec) return;
  if (rec.lockedUntil > Date.now()) {
    const secs = Math.max(1, Math.ceil((rec.lockedUntil - Date.now()) / 1000));
    throw new Error(`تم تجاوز عدد المحاولات المسموح به — يرجى الانتظار ${secs} ثانية ثم المحاولة مجداً`);
  }
  if (rec.failures >= maxAttempts) {
    authAttemptTracker.delete(key);
  }
}

function recordAuthFailure(key: string, maxAttempts = MAX_AUTH_ATTEMPTS): void {
  const now = Date.now();
  const prev = authAttemptTracker.get(key);
  const base = prev && prev.lockedUntil <= now ? prev.failures : 0;
  const failures = base + 1;
  if (failures >= maxAttempts) {
    authAttemptTracker.set(key, { failures: 0, lockedUntil: now + AUTH_LOCKOUT_MS });
  } else {
    authAttemptTracker.set(key, { failures, lockedUntil: 0 });
  }
}

function clearAuthFailures(key: string): void {
  authAttemptTracker.delete(key);
}

function refreshCurrentSession(): SessionUser | null {
  if (!currentSessionUser) return null;
  const fresh = db.getUserById(currentSessionUser.id) as unknown as SessionUser | null;
  if (!fresh || !fresh.active) {
    currentSessionUser = null;
    return null;
  }
  currentSessionUser = fresh;
  return currentSessionUser;
}

function requireAuth(): SessionUser {
  const user = refreshCurrentSession();
  if (!user) {
    throw new Error('يرجى تسجيل الدخول بحسابك أولاً قبل استخدام المنظومة');
  }
  return user;
}

function requireAdmin(): SessionUser {
  const user = requireAuth();
  if (user.role !== 'admin') {
    throw new Error('هذه الميزة مخصصة لمدير وصاحب الكافي فقط');
  }
  return user;
}

function requirePermission(perm: keyof UserPermissionsMap): SessionUser {
  const user = requireAuth();
  if (user.role === 'admin') return user;
  if (!user.permissions?.[perm]) {
    throw new Error('ليس لديك صلاحية للوصول إلى هذه الميزة — يمكن للمدير تفعيلها من الإعدادات');
  }
  return user;
}

function createMainWindow(): void {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar', 'assets', 'icon.png')
    : path.join(__dirname, '..', 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1100,
    minHeight: 680,
    title: 'كافي الخط — منظومة المبيعات والكاشير',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#FAF6F0',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const settings = db.getSettings();
  initAutoUpdater(
    mainWindow,
    String(settings.github_owner || 'tekkenimp-cloud'),
    String(settings.github_repo || 'kafi-alkhat-pos')
  );
}

async function renderHtmlInHiddenWindow<T>(
  html: string,
  action: (win: BrowserWindow) => Promise<T>,
  windowWidth = 900
): Promise<T> {
  const tmpFile = path.join(os.tmpdir(), `kafi-print-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.html`);
  fs.writeFileSync(tmpFile, html, 'utf8');

  const printWin = new BrowserWindow({
    show: false,
    width: windowWidth,
    height: 1100,
    backgroundColor: '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  try {
    await printWin.loadFile(tmpFile);
    await new Promise((r) => setTimeout(r, 220));
    return await action(printWin);
  } finally {
    if (!printWin.isDestroyed()) {
      printWin.close();
    }
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
  }
}

function runCommandAsync(file: string, args: string[], timeoutMs = 8000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr?.trim() || err.message));
      else resolve(stdout || '');
    });
  });
}

async function diagnoseWindowsPrinter(printerName: string): Promise<{
  found: boolean;
  name: string;
  portName: string;
  driverName: string;
  status: string;
  jobCount: number;
  usbPorts: string[];
  warning: string;
}> {
  if (process.platform !== 'win32') {
    return {
      found: false,
      name: printerName,
      portName: '',
      driverName: '',
      status: 'غير متاح',
      jobCount: 0,
      usbPorts: [],
      warning: '',
    };
  }
  const safeName = printerName.replace(/'/g, "''");
  const psScript = `
    $ErrorActionPreference = 'SilentlyContinue'
    $target = '${safeName}'
    $printers = @(Get-Printer)
    $p = if ($target) { $printers | Where-Object { $_.Name -eq $target } | Select-Object -First 1 } else { $printers | Where-Object { $_.Default -eq $true } | Select-Object -First 1 }
    if (-not $p) { $p = $printers | Select-Object -First 1 }
    $jobs = if ($p) { @(Get-PrintJob -PrinterName $p.Name).Count } else { 0 }
    $usbPorts = @(Get-PrinterPort | Where-Object { $_.Name -like 'USB*' } | Select-Object -ExpandProperty Name)
    [PSCustomObject]@{
      found = [bool]($null -ne $p)
      name = if ($p) { [string]$p.Name } else { $target }
      portName = if ($p) { [string]$p.PortName } else { '' }
      driverName = if ($p) { [string]$p.DriverName } else { '' }
      status = if ($p) { [string]$p.PrinterStatus } else { 'NotFound' }
      jobCount = [int]$jobs
      usbPorts = $usbPorts
    } | ConvertTo-Json -Compress
  `;
  const raw = await runCommandAsync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript]);
  const data = JSON.parse(raw.trim() || '{}');
  const port = String(data.portName || '');
  const status = String(data.status || '');
  const jobs = Number(data.jobCount || 0);
  const usbPorts: string[] = Array.isArray(data.usbPorts)
    ? data.usbPorts
    : data.usbPorts
      ? [String(data.usbPorts)]
      : [];

  let warning = '';
  if (!data.found) {
    warning = 'الطابعة غير موجودة في إعدادات ويندوز — تأكد من تثبيت تعريفها.';
  } else if (/^LPT|^COM/i.test(port)) {
    warning = `⚠️ الطابعة مربوطة على منفذ قديم (${port}) وليس منفذ USB! اضغط «خصائص الطابعة» ← تبويب «المنافذ / Ports» واختر منفذ USB (${usbPorts.join(' أو ') || 'USB001'}).`;
  } else if (/offline|paused|error|paperout|jammed/i.test(status)) {
    warning = `⚠️ حالة الطابعة في ويندوز هي (${status}) — افتح «طابور الطباعة» وتأكد من إلغاء «إيقاف الطباعة مؤقتاً» و«استخدام الطابعة دون اتصال».`;
  } else if (jobs > 0) {
    warning = `⚠️ يوجد ${jobs} أمر طباعة معلّق في طابور الطابعة! هذا يعني غالباً أن منفذ USB المختار (${port}) مختلف عن فتحة USB الموصّلة فيها الطابعة — اضغط «خصائص الطابعة» وجرب منفذ USB آخر (${usbPorts.join(' / ') || 'USB001 / USB002'}).`;
  }

  return {
    found: Boolean(data.found),
    name: String(data.name || printerName),
    portName: port,
    driverName: String(data.driverName || ''),
    status,
    jobCount: jobs,
    usbPorts,
    warning,
  };
}

async function printHtmlThermal(
  html: string,
  settings: Record<string, unknown>,
  opts?: { kind?: 'receipt' | 'kitchen'; overridePrinter?: string; overrideSilent?: boolean }
): Promise<void> {
  const kind = opts?.kind || 'receipt';
  const configuredPrinter =
    opts?.overridePrinter !== undefined
      ? opts.overridePrinter
      : kind === 'kitchen'
        ? String(settings.kitchen_printer || settings.receipt_printer || '')
        : String(settings.receipt_printer || '');
  const silent = opts?.overrideSilent !== undefined ? opts.overrideSilent : settings.silent_print !== false;
  const is58 = settings.receipt_width === '58mm';

  const printOpts: Electron.WebContentsPrintOptions = {
    silent,
    printBackground: true,
    color: false,
    margins: { marginType: 'none' },
  };
  if (configuredPrinter.trim()) {
    printOpts.deviceName = configuredPrinter.trim();
  }

  await renderHtmlInHiddenWindow(
    html,
    (win) =>
      new Promise<void>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(
              new Error(
                'تأخرت الطابعة عن الاستجابة (12 ثانية) — غالباً منفذ USB في تعريف الطابعة غير صحيح أو الطابعة متوقفة. اضغط «فحص الطابعة» أو «خصائص الطابعة» لتصحيح المنفذ.'
              )
            );
          }
        }, 12000);

        win.webContents.print(printOpts, (success, reason) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!success && reason !== 'cancelled') {
            reject(new Error(reason || 'تعذر الاتصال بالطابعة — تأكد من توصيلها وتشغيلها'));
          } else {
            resolve();
          }
        });
      }),
    is58 ? 240 : 320
  );
}

function registerIpcHandlers(): void {
  const handle = <Args extends unknown[], Result>(
    channel: string,
    fn: (...args: Args) => Result | Promise<Result>
  ) => {
    ipcMain.handle(channel, async (_event, ...args: unknown[]) => {
      try {
        const data = await fn(...(args as Args));
        return { ok: true, data };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err || 'حدث خطأ غير متوقع');
        return { ok: false, error: message };
      }
    });
  };

  // ==================== PUBLIC / AUTH CHANNELS ====================
  handle('app:info', () => {
    const ctx = db.getContext();
    const s = db.getSettings();
    return {
      version: app.getVersion(),
      isPackaged: app.isPackaged,
      dbPath: ctx.dbPath,
      backupsDir: ctx.backupsDir,
      githubOwner: String(s.github_owner || 'tekkenimp-cloud'),
      githubRepo: String(s.github_repo || 'kafi-alkhat-pos'),
    };
  });

  handle('settings:get', () => db.getSettings());

  handle('auth:session', () => {
    const s = db.getSettings();
    return {
      user: refreshCurrentSession(),
      hasDefaultAdmin: false, // Never expose credentials on login screen
      cafeName: String(s.cafe_name || 'كافي الخط'),
    };
  });

  handle('auth:publicUsers', () => db.listPublicUsers());

  handle('auth:login', (phone: string, pin: string) => {
    const cleanKey = `login:${String(phone || '').replace(/[^\d+]/g, '').trim() || 'empty'}`;
    assertNotRateLimited(cleanKey);
    assertNotRateLimited('login:global', 15);
    try {
      const user = db.loginUser(phone, pin) as unknown as SessionUser;
      clearAuthFailures(cleanKey);
      clearAuthFailures('login:global');
      currentSessionUser = user;
      return user;
    } catch (err) {
      recordAuthFailure(cleanKey);
      recordAuthFailure('login:global', 15);
      throw err;
    }
  });

  handle('auth:registerWorker', (input: Parameters<CafeDatabase['registerWorkerAccount']>[0]) => {
    assertNotRateLimited('register:global');
    recordAuthFailure('register:global');
    // Self-registered workers are created inactive (pending admin approval) and never auto-logged in
    return db.registerWorkerAccount(input);
  });

  handle('auth:logout', () => {
    currentSessionUser = null;
    return true;
  });

  // ==================== ADMIN-ONLY SETTINGS & USERS & PERMISSIONS ====================
  handle('settings:update', (partial: Record<string, unknown>) => {
    requireAdmin();
    const updated = db.updateSettings(partial);
    configureUpdaterRepo(String(updated.github_owner), String(updated.github_repo));
    return updated;
  });

  handle('users:list', () => {
    requireAdmin();
    return db.listUsers();
  });
  handle('users:verifyPin', (pin: string) => {
    const user = requireAuth();
    const rateKey = `verifyPin:${user.id}`;
    assertNotRateLimited(rateKey);
    const matched = db.verifyPin(pin);
    if (!matched) {
      recordAuthFailure(rateKey);
      return null;
    }
    clearAuthFailures(rateKey);
    return matched;
  });
  handle('users:save', (u: Parameters<CafeDatabase['saveUser']>[0]) => {
    requireAdmin();
    return db.saveUser(u);
  });
  handle('users:updatePermissions', (userId: number, perms: Partial<UserPermissionsMap>) => {
    requireAdmin();
    return db.updateUserPermissions(userId, perms);
  });
  handle('users:getDefaultPermissions', () => {
    requireAdmin();
    return db.getDefaultWorkerPermissions();
  });
  handle('users:updateDefaultPermissions', (perms: Partial<UserPermissionsMap>) => {
    requireAdmin();
    return db.updateDefaultWorkerPermissions(perms);
  });
  handle('users:delete', (id: number) => {
    requireAdmin();
    return db.deleteUser(id);
  });

  // ==================== CATEGORIES & PRODUCTS ====================
  handle('categories:list', () => {
    requireAuth();
    return db.listCategories();
  });
  handle('categories:save', (c: Parameters<CafeDatabase['saveCategory']>[0]) => {
    requirePermission('can_view_products');
    return db.saveCategory(c);
  });
  handle('categories:delete', (id: string) => {
    requirePermission('can_view_products');
    return db.deleteCategory(id);
  });

  handle('products:list', () => {
    const user = requireAuth();
    const list = db.listProducts();
    if (user.role !== 'admin' && !user.permissions.can_view_products) {
      return list.map((p) => ({ ...p, cost_price: 0 }));
    }
    return list;
  });
  handle('products:save', (p: Parameters<CafeDatabase['saveProduct']>[0]) => {
    requirePermission('can_view_products');
    return db.saveProduct(p);
  });
  handle('products:bulkUpdateCosts', (updates: Parameters<CafeDatabase['bulkUpdateProductCosts']>[0]) => {
    requirePermission('can_view_products');
    return db.bulkUpdateProductCosts(updates);
  });
  handle('products:delete', (id: number) => {
    requirePermission('can_view_products');
    return db.deleteProduct(id);
  });

  // ==================== HELD ORDERS / TABLES ====================
  handle('held:list', () => {
    requireAuth();
    return db.listHeldOrders();
  });
  handle('held:save', (h: Parameters<CafeDatabase['saveHeldOrder']>[0]) => {
    requireAuth();
    return db.saveHeldOrder(h);
  });
  handle('held:delete', (id: number) => {
    requireAuth();
    return db.deleteHeldOrder(id);
  });

  // ==================== ORDERS, MOVEMENT ("الحركة") & RETURNS ("الاسترجاع") ====================
  handle('orders:create', (input: Parameters<CafeDatabase['createOrder']>[0]) => {
    const user = requireAuth();
    return db.createOrder({
      ...input,
      cashier_id: user.id,
      cashier_name: user.name,
      cashier_phone: user.phone,
    });
  });

  handle('orders:list', (filter?: Parameters<CafeDatabase['listOrders']>[0]) => {
    const user = requireAuth();
    if (user.role === 'admin' || user.permissions.can_view_reports) {
      return db.listOrders(filter);
    }
    if (user.permissions.can_view_movement || user.permissions.can_refund) {
      // Non-admin workers can ONLY inspect their own current shift invoices
      const activeShift = db.getActiveShiftSummary();
      return db.listOrders({
        ...filter,
        shift_id: Number(activeShift.id),
        cashier_id: user.id,
      });
    }
    throw new Error('ليس لديك صلاحية عرض الفواتير');
  });

  handle('orders:get', (id: number) => {
    const user = requireAuth();
    const order = db.getOrder(id);
    if (!order) return undefined;
    if (user.role !== 'admin' && !user.permissions.can_view_reports && Number(order.cashier_id) !== user.id) {
      throw new Error('لا يمكنك عرض فواتير موظف آخر');
    }
    return order;
  });

  handle('orders:void', (id: number, reason: string) => {
    const user = requirePermission('can_refund');
    const order = db.getOrder(id);
    if (!order) throw new Error('الفاتورة غير موجودة');
    if (user.role !== 'admin') {
      if (Number(order.cashier_id) !== user.id) {
        throw new Error('يمكنك إلغاء الفواتير الصادرة من حسابك فقط — لإلغاء فاتورة موظف آخر راجع المدير');
      }
      const activeShift = db.getActiveShiftSummary();
      if (Number(order.shift_id) !== Number(activeShift.id)) {
        throw new Error('يمكنك إلغاء فواتير الوردية المفتوحة الحالية فقط — راجع المدير');
      }
    }
    return db.voidOrder(id, reason);
  });

  handle('movement:get', (opts?: { cashier_id?: number | null }) => {
    const user = requirePermission('can_view_movement');
    if (user.role === 'admin') {
      return db.getMovementSummary({ cashier_id: opts?.cashier_id ?? null });
    }
    // Workers ALWAYS see their own shift movement only
    return db.getMovementSummary({ cashier_id: user.id });
  });

  handle('returns:create', (input: Parameters<CafeDatabase['createReturn']>[0]) => {
    const user = requirePermission('can_refund');
    if (user.role !== 'admin') {
      const targetOrder = db.getOrder(input.order_id);
      if (targetOrder && Number(targetOrder.cashier_id) !== user.id) {
        throw new Error('يمكنك استرجاع الفواتير الصادرة من حسابك فقط — لاسترجاع فاتورة موظف آخر راجع المدير');
      }
    }
    return db.createReturn({
      ...input,
      cashier_id: user.id,
      cashier_name: user.name,
      cashier_phone: user.phone,
    });
  });

  handle('returns:list', (filter?: Parameters<CafeDatabase['listReturns']>[0]) => {
    const user = requirePermission('can_view_movement');
    if (user.role === 'admin') {
      return db.listReturns(filter);
    }
    return db.listReturns({ ...filter, cashier_id: user.id });
  });

  // ==================== CUSTOMERS & DEBT ====================
  handle('customers:list', () => {
    requireAuth();
    return db.listCustomers();
  });
  handle('customers:save', (c: Parameters<CafeDatabase['saveCustomer']>[0]) => {
    requireAuth();
    return db.saveCustomer(c);
  });
  handle('customers:delete', (id: number) => {
    requirePermission('can_view_customers');
    return db.deleteCustomer(id);
  });
  handle('customers:payDebt', (p: Parameters<CafeDatabase['recordDebtPayment']>[0]) => {
    const user = requirePermission('can_view_customers');
    return db.recordDebtPayment({ ...p, created_by: user.name });
  });
  handle('customers:statement', (id: number) => {
    requirePermission('can_view_customers');
    return db.getCustomerStatement(id);
  });

  // ==================== EXPENSES ====================
  handle('expenses:list', (filter?: Parameters<CafeDatabase['listExpenses']>[0]) => {
    requirePermission('can_view_expenses');
    return db.listExpenses(filter);
  });
  handle('expenses:create', (e: Parameters<CafeDatabase['createExpense']>[0]) => {
    const user = requirePermission('can_view_expenses');
    return db.createExpense({ ...e, created_by: user.name });
  });
  handle('expenses:delete', (id: number) => {
    requirePermission('can_view_expenses');
    return db.deleteExpense(id);
  });

  // ==================== SHIFTS / DAILY CLOSING ====================
  handle('shifts:active', () => {
    requirePermission('can_view_closing');
    return db.getActiveShiftSummary();
  });
  handle('shifts:updateOpeningCash', (amount: number) => {
    requirePermission('can_view_closing');
    return db.updateOpeningCash(amount);
  });
  handle('shifts:recalculateCosts', () => {
    requirePermission('can_view_closing');
    return db.recalculateActiveShiftCosts();
  });
  handle('shifts:close', (input: Parameters<CafeDatabase['closeActiveShift']>[0]) => {
    const user = requirePermission('can_view_closing');
    return db.closeActiveShift({ ...input, closed_by: user.name });
  });
  handle('shifts:history', (limit?: number) => {
    requirePermission('can_view_closing');
    return db.listClosedShifts(limit);
  });
  handle('shifts:get', (id: number) => {
    requirePermission('can_view_closing');
    return db.getShiftSummaryById(id);
  });

  // ==================== ANALYTICS & EXPORT ====================
  handle('analytics:get', (from: string, to: string) => {
    requirePermission('can_view_reports');
    return db.getAnalytics(from, to);
  });
  handle('analytics:exportCsv', async (from: string, to: string) => {
    requirePermission('can_view_reports');
    const csv = db.exportOrdersCsv(from, to);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow!, {
      title: 'حفظ تقرير المبيعات (Excel / CSV)',
      defaultPath: `كافي-الخط-مبيعات-${from}-إلى-${to}.csv`,
      filters: [{ name: 'ملف إكسل CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return { saved: false };
    fs.writeFileSync(filePath, csv, 'utf8');
    return { saved: true, filePath };
  });

  // ==================== PRINTING ====================
  handle('print:listPrinters', async () => {
    requireAuth();
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers.map((p) => ({
      name: p.name,
      displayName: p.displayName || p.name,
      isDefault: Boolean(p.isDefault),
    }));
  });

  handle('print:diagnose', async (deviceName?: string) => {
    requireAdmin();
    const settings = db.getSettings();
    const target = deviceName !== undefined ? deviceName : String(settings.receipt_printer || '');
    return diagnoseWindowsPrinter(target);
  });

  handle('print:windowsAction', async (action: 'testPage' | 'properties' | 'queue', deviceName?: string) => {
    requireAdmin();
    if (process.platform !== 'win32') throw new Error('هذه الأداة متاحة على نظام Windows فقط');
    const settings = db.getSettings();
    let target = (deviceName !== undefined ? deviceName : String(settings.receipt_printer || '')).trim();
    if (!target && mainWindow && !mainWindow.isDestroyed()) {
      const printers = await mainWindow.webContents.getPrintersAsync();
      target = printers.find((p) => p.isDefault)?.name || printers[0]?.name || '';
    }
    if (!target) throw new Error('لم يتم العثور على طابعة محددة');

    const flag = action === 'testPage' ? '/k' : action === 'properties' ? '/p' : '/o';
    // Fire rundll32 printui.dll without blocking UI on properties/queue dialogs
    execFile('rundll32.exe', ['printui.dll,PrintUIEntry', flag, '/n', target], { windowsHide: false }, () => {});
    return { ok: true, target };
  });

  handle('print:test', async (opts?: { deviceName?: string; receiptWidth?: string; silent?: boolean }) => {
    requireAdmin();
    const settings = db.getSettings();
    const effectiveSettings = {
      ...settings,
      receipt_width: opts?.receiptWidth === '58mm' ? '58mm' : opts?.receiptWidth === '80mm' ? '80mm' : settings.receipt_width,
    };
    const targetPrinter =
      opts?.deviceName !== undefined ? opts.deviceName : String(settings.receipt_printer || '');
    const html = buildTestReceiptHtml(effectiveSettings, targetPrinter);
    await printHtmlThermal(html, effectiveSettings, {
      kind: 'receipt',
      overridePrinter: targetPrinter,
      overrideSilent: opts?.silent,
    });
    return { printed: true };
  });

  handle('print:receipt', async (orderId: number) => {
    requireAuth();
    const order = db.getOrder(orderId);
    if (!order) throw new Error('الفاتورة غير موجودة');
    const settings = db.getSettings();
    const html = buildCustomerReceiptHtml(order, settings);
    await printHtmlThermal(html, settings, { kind: 'receipt' });
    return { printed: true };
  });

  handle('print:returnReceipt', async (returnId: number) => {
    requirePermission('can_refund');
    const ret = db.getReturn(returnId);
    if (!ret) throw new Error('إيصال الاسترجاع غير موجود');
    const settings = db.getSettings();
    const html = buildReturnReceiptHtml(ret, settings);
    await printHtmlThermal(html, settings, { kind: 'receipt' });
    return { printed: true };
  });

  handle('print:workerShiftSlip', async (cashierId?: number | null) => {
    const user = requirePermission('can_view_movement');
    const targetId = user.role === 'admin' ? (cashierId ?? null) : user.id;
    const movement = db.getMovementSummary({ cashier_id: targetId });
    const settings = db.getSettings();
    const html = buildWorkerShiftSlipHtml(movement, settings);
    await printHtmlThermal(html, settings, { kind: 'receipt' });
    return { printed: true };
  });

  handle('print:kitchen', async (payload: Record<string, unknown>) => {
    requireAuth();
    const settings = db.getSettings();
    const html = buildKitchenTicketHtml(payload, settings);
    await printHtmlThermal(html, settings, { kind: 'kitchen' });
    return { printed: true };
  });

  handle('print:shiftClosing', async (shiftId: number) => {
    requirePermission('can_view_closing');
    const shift = db.getShiftSummaryById(shiftId);
    const settings = db.getSettings();
    const html = buildShiftClosingHtml(shift, settings);
    await renderHtmlInHiddenWindow(
      html,
      (win) =>
        new Promise<void>((resolve, reject) => {
          win.webContents.print({ silent: false, printBackground: true }, (success, reason) => {
            if (!success && reason !== 'cancelled') reject(new Error(reason));
            else resolve();
          });
        })
    );
    return { printed: true };
  });

  handle('print:shiftPdf', async (shiftId: number) => {
    requirePermission('can_view_closing');
    const shift = db.getShiftSummaryById(shiftId);
    const settings = db.getSettings();
    const html = buildShiftClosingHtml(shift, settings);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow!, {
      title: 'حفظ تقرير تقفيلة اليوم بصيغة PDF',
      defaultPath: `تقفيلة-كافي-الخط-وردية-${shiftId}.pdf`,
      filters: [{ name: 'ملف PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return { saved: false };
    const pdfBuf = await renderHtmlInHiddenWindow(html, (win) =>
      win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
    );
    fs.writeFileSync(filePath, pdfBuf);
    shell.openPath(filePath);
    return { saved: true, filePath };
  });

  // ==================== BACKUP & RESTORE (ADMIN ONLY) ====================
  handle('backup:save', async () => {
    requireAdmin();
    const date = todayDateStr();
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow!, {
      title: 'حفظ نسخة احتياطية لقاعدة بيانات كافي الخط',
      defaultPath: `نسخة-احتياطية-كافي-الخط-${date}.sqlite`,
      filters: [{ name: 'قاعدة بيانات كافي الخط', extensions: ['sqlite'] }],
    });
    if (canceled || !filePath) return { saved: false };
    db.backupToFile(filePath);
    return { saved: true, filePath };
  });

  handle('backup:restore', async () => {
    requireAdmin();
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow!, {
      title: 'استعادة نسخة احتياطية لمنظومة كافي الخط',
      filters: [{ name: 'قاعدة بيانات كافي الخط', extensions: ['sqlite'] }],
      properties: ['openFile'],
    });
    if (canceled || !filePaths[0]) return { restored: false };
    await db.restoreFromFile(filePaths[0]);
    return { restored: true };
  });

  handle('backup:openFolder', () => {
    requireAdmin();
    shell.openPath(db.getContext().backupsDir);
    return true;
  });

  // ==================== AUTO-UPDATER ====================
  handle('updater:status', () => getUpdaterStatus());
  handle('updater:check', () => {
    requireAdmin();
    return checkForUpdatesManual();
  });
  handle('updater:install', () => {
    requireAdmin();
    quitAndInstallUpdate();
    return true;
  });

  handle('shell:openExternal', (url: string) => {
    if (url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return true;
  });
}

app.whenReady().then(async () => {
  db = new CafeDatabase(app.getPath('userData'));
  await db.init();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  db?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

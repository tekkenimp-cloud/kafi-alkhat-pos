import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import { CafeDatabase } from './db/database';
import {
  buildCustomerReceiptHtml,
  buildKitchenTicketHtml,
  buildShiftClosingHtml,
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
  created_at: string;
}

let mainWindow: BrowserWindow | null = null;
let db: CafeDatabase;
let currentSessionUser: SessionUser | null = null;

function requireAuth(): SessionUser {
  if (!currentSessionUser) {
    throw new Error('يرجى تسجيل الدخول بحسابك أولاً قبل استخدام المنظومة');
  }
  return currentSessionUser;
}

function requireAdmin(): SessionUser {
  const user = requireAuth();
  if (user.role !== 'admin') {
    throw new Error('هذه الميزة مخصصة لمدير وصاحب الكافي فقط');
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
  action: (win: BrowserWindow) => Promise<T>
): Promise<T> {
  const printWin = new BrowserWindow({
    show: false,
    width: 900,
    height: 1100,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  try {
    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await new Promise((r) => setTimeout(r, 200));
    return await action(printWin);
  } finally {
    if (!printWin.isDestroyed()) {
      printWin.close();
    }
  }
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
      user: currentSessionUser,
      hasDefaultAdmin: db.hasDefaultAdminCredentials(),
      cafeName: String(s.cafe_name || 'كافي الخط'),
    };
  });

  handle('auth:publicUsers', () => db.listPublicUsers());

  handle('auth:login', (phone: string, pin: string) => {
    const user = db.loginUser(phone, pin) as unknown as SessionUser;
    currentSessionUser = user;
    return user;
  });

  handle('auth:registerWorker', (input: Parameters<CafeDatabase['registerWorkerAccount']>[0]) => {
    const user = db.registerWorkerAccount(input) as unknown as SessionUser;
    currentSessionUser = user;
    return user;
  });

  handle('auth:logout', () => {
    currentSessionUser = null;
    return true;
  });

  // ==================== ADMIN-ONLY SETTINGS & USERS ====================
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
  handle('users:verifyPin', (pin: string) => db.verifyPin(pin));
  handle('users:save', (u: Parameters<CafeDatabase['saveUser']>[0]) => {
    requireAdmin();
    return db.saveUser(u);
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
    requireAdmin();
    return db.saveCategory(c);
  });
  handle('categories:delete', (id: string) => {
    requireAdmin();
    return db.deleteCategory(id);
  });

  handle('products:list', () => {
    const user = requireAuth();
    const list = db.listProducts();
    // Hide wholesale cost_price from non-admin workers!
    if (user.role !== 'admin') {
      return list.map((p) => ({ ...p, cost_price: 0 }));
    }
    return list;
  });
  handle('products:save', (p: Parameters<CafeDatabase['saveProduct']>[0]) => {
    requireAdmin();
    return db.saveProduct(p);
  });
  handle('products:bulkUpdateCosts', (updates: Parameters<CafeDatabase['bulkUpdateProductCosts']>[0]) => {
    requireAdmin();
    return db.bulkUpdateProductCosts(updates);
  });
  handle('products:delete', (id: number) => {
    requireAdmin();
    return db.deleteProduct(id);
  });

  // ==================== HELD ORDERS / TABLES (CASHIER + ADMIN) ====================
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

  // ==================== ORDERS ====================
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
    requireAdmin();
    return db.listOrders(filter);
  });
  handle('orders:get', (id: number) => {
    requireAuth();
    return db.getOrder(id);
  });
  handle('orders:void', (id: number, reason: string) => {
    requireAdmin();
    return db.voidOrder(id, reason);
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
    requireAdmin();
    return db.deleteCustomer(id);
  });
  handle('customers:payDebt', (p: Parameters<CafeDatabase['recordDebtPayment']>[0]) => {
    const admin = requireAdmin();
    return db.recordDebtPayment({ ...p, created_by: admin.name });
  });
  handle('customers:statement', (id: number) => {
    requireAdmin();
    return db.getCustomerStatement(id);
  });

  // ==================== EXPENSES (ADMIN ONLY) ====================
  handle('expenses:list', (filter?: Parameters<CafeDatabase['listExpenses']>[0]) => {
    requireAdmin();
    return db.listExpenses(filter);
  });
  handle('expenses:create', (e: Parameters<CafeDatabase['createExpense']>[0]) => {
    const admin = requireAdmin();
    return db.createExpense({ ...e, created_by: admin.name });
  });
  handle('expenses:delete', (id: number) => {
    requireAdmin();
    return db.deleteExpense(id);
  });

  // ==================== SHIFTS / DAILY CLOSING (ADMIN ONLY) ====================
  handle('shifts:active', () => {
    requireAdmin();
    return db.getActiveShiftSummary();
  });
  handle('shifts:updateOpeningCash', (amount: number) => {
    requireAdmin();
    return db.updateOpeningCash(amount);
  });
  handle('shifts:recalculateCosts', () => {
    requireAdmin();
    return db.recalculateActiveShiftCosts();
  });
  handle('shifts:close', (input: Parameters<CafeDatabase['closeActiveShift']>[0]) => {
    const admin = requireAdmin();
    return db.closeActiveShift({ ...input, closed_by: admin.name });
  });
  handle('shifts:history', (limit?: number) => {
    requireAdmin();
    return db.listClosedShifts(limit);
  });
  handle('shifts:get', (id: number) => {
    requireAdmin();
    return db.getShiftSummaryById(id);
  });

  // ==================== ANALYTICS & EXPORT (ADMIN ONLY) ====================
  handle('analytics:get', (from: string, to: string) => {
    requireAdmin();
    return db.getAnalytics(from, to);
  });
  handle('analytics:exportCsv', async (from: string, to: string) => {
    requireAdmin();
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
  handle('print:receipt', async (orderId: number) => {
    requireAuth();
    const order = db.getOrder(orderId);
    if (!order) throw new Error('الفاتورة غير موجودة');
    const settings = db.getSettings();
    const html = buildCustomerReceiptHtml(order, settings);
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

  handle('print:kitchen', async (payload: Record<string, unknown>) => {
    requireAuth();
    const settings = db.getSettings();
    const html = buildKitchenTicketHtml(payload, settings);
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

  handle('print:shiftClosing', async (shiftId: number) => {
    requireAdmin();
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
    requireAdmin();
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
    const date = new Date().toISOString().slice(0, 10);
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

import { contextBridge, ipcRenderer } from 'electron';

const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('kafiApi', {
  appInfo: () => invoke('app:info'),
  getSettings: () => invoke('settings:get'),
  updateSettings: (partial: Record<string, unknown>) => invoke('settings:update', partial),

  // Authentication & Session
  getAuthSession: () => invoke('auth:session'),
  listPublicUsers: () => invoke('auth:publicUsers'),
  login: (phone: string, pin: string) => invoke('auth:login', phone, pin),
  registerWorker: (input: { name: string; phone: string; pin: string }) =>
    invoke('auth:registerWorker', input),
  logout: () => invoke('auth:logout'),

  // Users & Permissions Management (Admin only)
  listUsers: () => invoke('users:list'),
  verifyPin: (pin: string) => invoke('users:verifyPin', pin),
  saveUser: (user: unknown) => invoke('users:save', user),
  updateUserPermissions: (userId: number, permissions: unknown) =>
    invoke('users:updatePermissions', userId, permissions),
  getDefaultWorkerPermissions: () => invoke('users:getDefaultPermissions'),
  updateDefaultWorkerPermissions: (permissions: unknown) =>
    invoke('users:updateDefaultPermissions', permissions),
  deleteUser: (id: number) => invoke('users:delete', id),

  // Categories & Products
  listCategories: () => invoke('categories:list'),
  saveCategory: (cat: unknown) => invoke('categories:save', cat),
  deleteCategory: (id: string) => invoke('categories:delete', id),

  listProducts: () => invoke('products:list'),
  saveProduct: (prod: unknown) => invoke('products:save', prod),
  bulkUpdateProductCosts: (updates: unknown) => invoke('products:bulkUpdateCosts', updates),
  deleteProduct: (id: number) => invoke('products:delete', id),

  // Held Orders / Tables
  listHeldOrders: () => invoke('held:list'),
  saveHeldOrder: (order: unknown) => invoke('held:save', order),
  deleteHeldOrder: (id: number) => invoke('held:delete', id),

  // Orders & Movement & Returns ("الاسترجاع" و "الحركة")
  createOrder: (input: unknown) => invoke('orders:create', input),
  listOrders: (filter?: unknown) => invoke('orders:list', filter),
  getOrder: (id: number) => invoke('orders:get', id),
  voidOrder: (id: number, reason: string) => invoke('orders:void', id, reason),

  getMovement: (opts?: { cashier_id?: number | null }) => invoke('movement:get', opts),
  createReturn: (input: unknown) => invoke('returns:create', input),
  listReturns: (filter?: unknown) => invoke('returns:list', filter),

  // Customers & Debt
  listCustomers: () => invoke('customers:list'),
  saveCustomer: (cust: unknown) => invoke('customers:save', cust),
  deleteCustomer: (id: number) => invoke('customers:delete', id),
  recordDebtPayment: (input: unknown) => invoke('customers:payDebt', input),
  getCustomerStatement: (id: number) => invoke('customers:statement', id),

  // Expenses
  listExpenses: (filter?: unknown) => invoke('expenses:list', filter),
  createExpense: (input: unknown) => invoke('expenses:create', input),
  deleteExpense: (id: number) => invoke('expenses:delete', id),

  // Shifts / Daily Closing ("تقفيلة اليوم")
  getActiveShift: () => invoke('shifts:active'),
  updateOpeningCash: (amount: number) => invoke('shifts:updateOpeningCash', amount),
  recalculateActiveShiftCosts: () => invoke('shifts:recalculateCosts'),
  closeActiveShift: (input: unknown) => invoke('shifts:close', input),
  listClosedShifts: (limit?: number) => invoke('shifts:history', limit),
  getShiftById: (id: number) => invoke('shifts:get', id),

  // Analytics & Export
  getAnalytics: (from: string, to: string) => invoke('analytics:get', from, to),
  exportOrdersCsv: (from: string, to: string) => invoke('analytics:exportCsv', from, to),

  // Printing & PDF
  listPrinters: () => invoke('print:listPrinters'),
  diagnosePrinter: (deviceName?: string) => invoke('print:diagnose', deviceName),
  windowsPrinterAction: (action: 'testPage' | 'properties' | 'queue', deviceName?: string) =>
    invoke('print:windowsAction', action, deviceName),
  testPrint: (opts?: { deviceName?: string; receiptWidth?: string; silent?: boolean }) =>
    invoke('print:test', opts),
  printReceipt: (orderId: number) => invoke('print:receipt', orderId),
  printReturnReceipt: (returnId: number) => invoke('print:returnReceipt', returnId),
  printWorkerShiftSlip: (cashierId?: number | null) => invoke('print:workerShiftSlip', cashierId),
  printKitchenTicket: (payload: unknown) => invoke('print:kitchen', payload),
  printShiftClosing: (shiftId: number) => invoke('print:shiftClosing', shiftId),
  exportShiftPdf: (shiftId: number) => invoke('print:shiftPdf', shiftId),

  // Backup & Restore (Admin only)
  backupDatabase: () => invoke('backup:save'),
  restoreDatabase: () => invoke('backup:restore'),
  openBackupsFolder: () => invoke('backup:openFolder'),

  // Auto-Updater (GitHub)
  getUpdaterStatus: () => invoke('updater:status'),
  checkForUpdates: () => invoke('updater:check'),
  quitAndInstallUpdate: () => invoke('updater:install'),
  openExternalUrl: (url: string) => invoke('shell:openExternal', url),
  onUpdaterStatus: (cb: (status: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: unknown) => cb(status);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});

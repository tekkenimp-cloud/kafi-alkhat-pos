import type {
  AnalyticsReport,
  AppInfo,
  AppSettings,
  CartItemInput,
  Category,
  Customer,
  DebtPayment,
  Expense,
  HeldOrder,
  MovementSummary,
  Order,
  PrinterDeviceInfo,
  PrinterDiagnosticInfo,
  Product,
  PublicUserAccount,
  ReturnRecord,
  ShiftSummary,
  UpdateStatus,
  UserAccount,
  UserPermissions,
} from '../types/pos';

interface IpcResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

declare global {
  interface Window {
    kafiApi: {
      appInfo: () => Promise<IpcResponse<AppInfo>>;
      getSettings: () => Promise<IpcResponse<AppSettings>>;
      updateSettings: (partial: Partial<AppSettings>) => Promise<IpcResponse<AppSettings>>;

      getAuthSession: () =>
        Promise<
          IpcResponse<{
            user: UserAccount | null;
            hasDefaultAdmin: boolean;
            cafeName: string;
          }>
        >;
      listPublicUsers: () => Promise<IpcResponse<PublicUserAccount[]>>;
      login: (phone: string, pin: string) => Promise<IpcResponse<UserAccount>>;
      registerWorker: (input: { name: string; phone: string; pin: string }) => Promise<IpcResponse<UserAccount>>;
      logout: () => Promise<IpcResponse<boolean>>;

      listUsers: () => Promise<IpcResponse<UserAccount[]>>;
      verifyPin: (pin: string) => Promise<IpcResponse<UserAccount | null>>;
      saveUser: (user: Partial<UserAccount> & { phone: string; pin?: string }) => Promise<IpcResponse<UserAccount>>;
      updateUserPermissions: (
        userId: number,
        permissions: Partial<UserPermissions>
      ) => Promise<IpcResponse<UserAccount>>;
      getDefaultWorkerPermissions: () => Promise<IpcResponse<UserPermissions>>;
      updateDefaultWorkerPermissions: (
        permissions: Partial<UserPermissions>
      ) => Promise<IpcResponse<UserPermissions>>;
      deleteUser: (id: number) => Promise<IpcResponse<void>>;

      listCategories: () => Promise<IpcResponse<Category[]>>;
      saveCategory: (cat: Partial<Category>) => Promise<IpcResponse<Category>>;
      deleteCategory: (id: string) => Promise<IpcResponse<void>>;

      listProducts: () => Promise<IpcResponse<Product[]>>;
      saveProduct: (prod: Partial<Product>) => Promise<IpcResponse<Product>>;
      bulkUpdateProductCosts: (
        updates: Array<{ id: number; cost_price: number; price?: number }>
      ) => Promise<IpcResponse<number>>;
      deleteProduct: (id: number) => Promise<IpcResponse<void>>;

      listHeldOrders: () => Promise<IpcResponse<HeldOrder[]>>;
      saveHeldOrder: (order: {
        id?: number;
        label: string;
        order_type: 'takeaway' | 'dine_in';
        table_no?: number | null;
        customer_id?: number | null;
        discount_type?: 'fixed' | 'percent';
        discount_value?: number;
        notes?: string;
        items: CartItemInput[];
      }) => Promise<IpcResponse<HeldOrder>>;
      deleteHeldOrder: (id: number) => Promise<IpcResponse<void>>;

      createOrder: (input: {
        order_type: 'takeaway' | 'dine_in';
        table_no?: number | null;
        customer_id?: number | null;
        customer_name?: string;
        discount_type?: 'fixed' | 'percent';
        discount_value?: number;
        payment_method: 'cash' | 'card' | 'credit';
        amount_paid?: number;
        notes?: string;
        cashier_name?: string;
        held_order_id?: number | null;
        items: CartItemInput[];
      }) => Promise<IpcResponse<Order>>;
      listOrders: (filter?: {
        from?: string;
        to?: string;
        shift_id?: number;
        cashier_id?: number;
        search?: string;
        payment_method?: string;
        limit?: number;
      }) => Promise<IpcResponse<Order[]>>;
      getOrder: (id: number) => Promise<IpcResponse<Order>>;
      voidOrder: (id: number, reason: string) => Promise<IpcResponse<Order>>;

      getMovement: (opts?: { cashier_id?: number | null }) => Promise<IpcResponse<MovementSummary>>;
      createReturn: (input: {
        order_id: number;
        reason?: string;
        items: Array<{ order_item_id: number; qty: number }>;
      }) => Promise<IpcResponse<ReturnRecord>>;
      listReturns: (filter?: {
        shift_id?: number;
        order_id?: number;
        cashier_id?: number;
        limit?: number;
      }) => Promise<IpcResponse<ReturnRecord[]>>;

      listCustomers: () => Promise<IpcResponse<Customer[]>>;
      saveCustomer: (cust: Partial<Customer>) => Promise<IpcResponse<Customer>>;
      deleteCustomer: (id: number) => Promise<IpcResponse<void>>;
      recordDebtPayment: (input: {
        customer_id: number;
        amount: number;
        payment_method: 'cash' | 'card';
        notes?: string;
        created_by?: string;
      }) => Promise<IpcResponse<DebtPayment>>;
      getCustomerStatement: (
        id: number
      ) => Promise<IpcResponse<{ customer: Customer; orders: Order[]; payments: DebtPayment[] }>>;

      listExpenses: (filter?: { shift_id?: number; from?: string; to?: string }) => Promise<IpcResponse<Expense[]>>;
      createExpense: (input: {
        category: string;
        title: string;
        amount: number;
        payment_source: 'drawer_cash' | 'external';
        notes?: string;
        created_by?: string;
      }) => Promise<IpcResponse<Expense>>;
      deleteExpense: (id: number) => Promise<IpcResponse<void>>;

      getActiveShift: () => Promise<IpcResponse<ShiftSummary>>;
      updateOpeningCash: (amount: number) => Promise<IpcResponse<ShiftSummary>>;
      recalculateActiveShiftCosts: () => Promise<IpcResponse<ShiftSummary>>;
      closeActiveShift: (input: {
        closing_cash_counted: number;
        notes?: string;
        closed_by?: string;
        next_opening_cash?: number;
      }) => Promise<IpcResponse<{ closedShift: ShiftSummary; newShift: ShiftSummary }>>;
      listClosedShifts: (limit?: number) => Promise<IpcResponse<ShiftSummary[]>>;
      getShiftById: (id: number) => Promise<IpcResponse<ShiftSummary>>;

      getAnalytics: (from: string, to: string) => Promise<IpcResponse<AnalyticsReport>>;
      exportOrdersCsv: (from: string, to: string) => Promise<IpcResponse<{ saved: boolean; filePath?: string }>>;

      listPrinters: () => Promise<IpcResponse<PrinterDeviceInfo[]>>;
      diagnosePrinter: (deviceName?: string) => Promise<IpcResponse<PrinterDiagnosticInfo>>;
      windowsPrinterAction: (
        action: 'testPage' | 'properties' | 'queue',
        deviceName?: string
      ) => Promise<IpcResponse<{ ok: boolean; target: string }>>;
      testPrint: (opts?: {
        deviceName?: string;
        receiptWidth?: string;
        silent?: boolean;
      }) => Promise<IpcResponse<{ printed: boolean }>>;
      printReceipt: (orderId: number) => Promise<IpcResponse<{ printed: boolean }>>;
      printReturnReceipt: (returnId: number) => Promise<IpcResponse<{ printed: boolean }>>;
      printWorkerShiftSlip: (cashierId?: number | null) => Promise<IpcResponse<{ printed: boolean }>>;
      printKitchenTicket: (payload: Record<string, unknown>) => Promise<IpcResponse<{ printed: boolean }>>;
      printShiftClosing: (shiftId: number) => Promise<IpcResponse<{ printed: boolean }>>;
      exportShiftPdf: (shiftId: number) => Promise<IpcResponse<{ saved: boolean; filePath?: string }>>;

      backupDatabase: () => Promise<IpcResponse<{ saved: boolean; filePath?: string }>>;
      restoreDatabase: () => Promise<IpcResponse<{ restored: boolean }>>;
      openBackupsFolder: () => Promise<IpcResponse<boolean>>;

      getUpdaterStatus: () => Promise<IpcResponse<UpdateStatus>>;
      checkForUpdates: () => Promise<IpcResponse<UpdateStatus>>;
      quitAndInstallUpdate: () => Promise<IpcResponse<boolean>>;
      openExternalUrl: (url: string) => Promise<IpcResponse<boolean>>;
      onUpdaterStatus: (cb: (status: UpdateStatus) => void) => () => void;
    };
  }
}

async function unwrap<T>(promise: Promise<IpcResponse<T>>): Promise<T> {
  const res = await promise;
  if (!res.ok) {
    throw new Error(res.error || 'حدث خطأ في الاتصال بقاعدة البيانات');
  }
  return res.data as T;
}

export const api = {
  appInfo: () => unwrap(window.kafiApi.appInfo()),
  getSettings: () => unwrap(window.kafiApi.getSettings()),
  updateSettings: (partial: Partial<AppSettings>) => unwrap(window.kafiApi.updateSettings(partial)),

  getAuthSession: () => unwrap(window.kafiApi.getAuthSession()),
  listPublicUsers: () => unwrap(window.kafiApi.listPublicUsers()),
  login: (phone: string, pin: string) => unwrap(window.kafiApi.login(phone, pin)),
  registerWorker: (input: { name: string; phone: string; pin: string }) =>
    unwrap(window.kafiApi.registerWorker(input)),
  logout: () => unwrap(window.kafiApi.logout()),

  listUsers: () => unwrap(window.kafiApi.listUsers()),
  verifyPin: (pin: string) => unwrap(window.kafiApi.verifyPin(pin)),
  saveUser: (user: Partial<UserAccount> & { phone: string; pin?: string }) => unwrap(window.kafiApi.saveUser(user)),
  updateUserPermissions: (userId: number, permissions: Partial<UserPermissions>) =>
    unwrap(window.kafiApi.updateUserPermissions(userId, permissions)),
  getDefaultWorkerPermissions: () => unwrap(window.kafiApi.getDefaultWorkerPermissions()),
  updateDefaultWorkerPermissions: (permissions: Partial<UserPermissions>) =>
    unwrap(window.kafiApi.updateDefaultWorkerPermissions(permissions)),
  deleteUser: (id: number) => unwrap(window.kafiApi.deleteUser(id)),

  listCategories: () => unwrap(window.kafiApi.listCategories()),
  saveCategory: (cat: Partial<Category>) => unwrap(window.kafiApi.saveCategory(cat)),
  deleteCategory: (id: string) => unwrap(window.kafiApi.deleteCategory(id)),

  listProducts: () => unwrap(window.kafiApi.listProducts()),
  saveProduct: (prod: Partial<Product>) => unwrap(window.kafiApi.saveProduct(prod)),
  bulkUpdateProductCosts: (updates: Array<{ id: number; cost_price: number; price?: number }>) =>
    unwrap(window.kafiApi.bulkUpdateProductCosts(updates)),
  deleteProduct: (id: number) => unwrap(window.kafiApi.deleteProduct(id)),

  listHeldOrders: () => unwrap(window.kafiApi.listHeldOrders()),
  saveHeldOrder: (order: Parameters<Window['kafiApi']['saveHeldOrder']>[0]) =>
    unwrap(window.kafiApi.saveHeldOrder(order)),
  deleteHeldOrder: (id: number) => unwrap(window.kafiApi.deleteHeldOrder(id)),

  createOrder: (input: Parameters<Window['kafiApi']['createOrder']>[0]) =>
    unwrap(window.kafiApi.createOrder(input)),
  listOrders: (filter?: Parameters<Window['kafiApi']['listOrders']>[0]) =>
    unwrap(window.kafiApi.listOrders(filter)),
  getOrder: (id: number) => unwrap(window.kafiApi.getOrder(id)),
  voidOrder: (id: number, reason: string) => unwrap(window.kafiApi.voidOrder(id, reason)),

  getMovement: (opts?: { cashier_id?: number | null }) => unwrap(window.kafiApi.getMovement(opts)),
  createReturn: (input: Parameters<Window['kafiApi']['createReturn']>[0]) =>
    unwrap(window.kafiApi.createReturn(input)),
  listReturns: (filter?: Parameters<Window['kafiApi']['listReturns']>[0]) =>
    unwrap(window.kafiApi.listReturns(filter)),

  listCustomers: () => unwrap(window.kafiApi.listCustomers()),
  saveCustomer: (cust: Partial<Customer>) => unwrap(window.kafiApi.saveCustomer(cust)),
  deleteCustomer: (id: number) => unwrap(window.kafiApi.deleteCustomer(id)),
  recordDebtPayment: (input: Parameters<Window['kafiApi']['recordDebtPayment']>[0]) =>
    unwrap(window.kafiApi.recordDebtPayment(input)),
  getCustomerStatement: (id: number) => unwrap(window.kafiApi.getCustomerStatement(id)),

  listExpenses: (filter?: Parameters<Window['kafiApi']['listExpenses']>[0]) =>
    unwrap(window.kafiApi.listExpenses(filter)),
  createExpense: (input: Parameters<Window['kafiApi']['createExpense']>[0]) =>
    unwrap(window.kafiApi.createExpense(input)),
  deleteExpense: (id: number) => unwrap(window.kafiApi.deleteExpense(id)),

  getActiveShift: () => unwrap(window.kafiApi.getActiveShift()),
  updateOpeningCash: (amount: number) => unwrap(window.kafiApi.updateOpeningCash(amount)),
  recalculateActiveShiftCosts: () => unwrap(window.kafiApi.recalculateActiveShiftCosts()),
  closeActiveShift: (input: Parameters<Window['kafiApi']['closeActiveShift']>[0]) =>
    unwrap(window.kafiApi.closeActiveShift(input)),
  listClosedShifts: (limit?: number) => unwrap(window.kafiApi.listClosedShifts(limit)),
  getShiftById: (id: number) => unwrap(window.kafiApi.getShiftById(id)),

  getAnalytics: (from: string, to: string) => unwrap(window.kafiApi.getAnalytics(from, to)),
  exportOrdersCsv: (from: string, to: string) => unwrap(window.kafiApi.exportOrdersCsv(from, to)),

  listPrinters: () => unwrap(window.kafiApi.listPrinters()),
  diagnosePrinter: (deviceName?: string) => unwrap(window.kafiApi.diagnosePrinter(deviceName)),
  windowsPrinterAction: (action: 'testPage' | 'properties' | 'queue', deviceName?: string) =>
    unwrap(window.kafiApi.windowsPrinterAction(action, deviceName)),
  testPrint: (opts?: { deviceName?: string; receiptWidth?: string; silent?: boolean }) =>
    unwrap(window.kafiApi.testPrint(opts)),
  printReceipt: (orderId: number) => unwrap(window.kafiApi.printReceipt(orderId)),
  printReturnReceipt: (returnId: number) => unwrap(window.kafiApi.printReturnReceipt(returnId)),
  printWorkerShiftSlip: (cashierId?: number | null) => unwrap(window.kafiApi.printWorkerShiftSlip(cashierId)),
  printKitchenTicket: (payload: Record<string, unknown>) => unwrap(window.kafiApi.printKitchenTicket(payload)),
  printShiftClosing: (shiftId: number) => unwrap(window.kafiApi.printShiftClosing(shiftId)),
  exportShiftPdf: (shiftId: number) => unwrap(window.kafiApi.exportShiftPdf(shiftId)),

  backupDatabase: () => unwrap(window.kafiApi.backupDatabase()),
  restoreDatabase: () => unwrap(window.kafiApi.restoreDatabase()),
  openBackupsFolder: () => unwrap(window.kafiApi.openBackupsFolder()),

  getUpdaterStatus: () => unwrap(window.kafiApi.getUpdaterStatus()),
  checkForUpdates: () => unwrap(window.kafiApi.checkForUpdates()),
  quitAndInstallUpdate: () => unwrap(window.kafiApi.quitAndInstallUpdate()),
  openExternalUrl: (url: string) => unwrap(window.kafiApi.openExternalUrl(url)),
  onUpdaterStatus: (cb: (status: UpdateStatus) => void) => window.kafiApi.onUpdaterStatus(cb),
};

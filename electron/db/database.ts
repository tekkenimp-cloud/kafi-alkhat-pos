import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import initSqlJs, { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import { DEFAULT_SETTINGS, INITIAL_CATEGORIES, INITIAL_PRODUCTS } from './seed';

export interface DbContext {
  dbPath: string;
  backupsDir: string;
}

export interface ProductInput {
  id?: number;
  category_id: string;
  name: string;
  price: number;
  cost_price: number;
  track_stock?: boolean;
  stock_qty?: number;
  low_stock_threshold?: number;
  icon?: string;
  barcode?: string;
  available?: boolean;
  sort_order?: number;
}

export interface CategoryInput {
  id?: string;
  name: string;
  icon?: string;
  color?: string;
  sort_order?: number;
}

export interface OrderItemPayload {
  product_id: number;
  product_name: string;
  category_id: string;
  category_name: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  notes?: string;
}

export interface CreateOrderInput {
  order_type: 'takeaway' | 'dine_in';
  table_no?: number | null;
  customer_id?: number | null;
  customer_name?: string;
  discount_type?: 'fixed' | 'percent';
  discount_value?: number;
  payment_method: 'cash' | 'card' | 'credit';
  amount_paid?: number;
  notes?: string;
  cashier_id?: number | null;
  cashier_name?: string;
  cashier_phone?: string;
  held_order_id?: number | null;
  items: OrderItemPayload[];
}

export interface HeldOrderInput {
  id?: number;
  label: string;
  order_type: 'takeaway' | 'dine_in';
  table_no?: number | null;
  customer_id?: number | null;
  discount_type?: 'fixed' | 'percent';
  discount_value?: number;
  notes?: string;
  items: OrderItemPayload[];
}

export interface ExpenseInput {
  category: string;
  title: string;
  amount: number;
  payment_source: 'drawer_cash' | 'external';
  notes?: string;
  created_by?: string;
}

export interface CustomerInput {
  id?: number;
  name: string;
  phone?: string;
  notes?: string;
  credit_limit?: number;
}

export interface DebtPaymentInput {
  customer_id: number;
  amount: number;
  payment_method: 'cash' | 'card';
  notes?: string;
  created_by?: string;
}

export interface CloseShiftInput {
  closing_cash_counted: number;
  notes?: string;
  closed_by?: string;
  next_opening_cash?: number;
}

export interface UserPermissionsMap {
  can_sell: boolean;
  can_view_movement: boolean;
  can_refund: boolean;
  can_view_products: boolean;
  can_view_closing: boolean;
  can_view_expenses: boolean;
  can_view_customers: boolean;
  can_view_reports: boolean;
}

export const DEFAULT_WORKER_PERMISSIONS: UserPermissionsMap = {
  can_sell: true,
  can_view_movement: true,
  can_refund: true,
  can_view_products: false,
  can_view_closing: false,
  can_view_expenses: false,
  can_view_customers: false,
  can_view_reports: false,
};

export const ALL_ADMIN_PERMISSIONS: UserPermissionsMap = {
  can_sell: true,
  can_view_movement: true,
  can_refund: true,
  can_view_products: true,
  can_view_closing: true,
  can_view_expenses: true,
  can_view_customers: true,
  can_view_reports: true,
};

export interface UserInput {
  id?: number;
  name: string;
  phone: string;
  role: 'admin' | 'cashier';
  pin?: string;
  active?: boolean;
  permissions?: Partial<UserPermissionsMap>;
}

export interface RegisterWorkerInput {
  name: string;
  phone: string;
  pin: string;
}

export interface CreateReturnInput {
  order_id: number;
  reason?: string;
  cashier_id?: number | null;
  cashier_name?: string;
  cashier_phone?: string;
  items: Array<{
    order_item_id: number;
    qty: number;
  }>;
}

function normalizePhone(phone: string): string {
  return String(phone || '').replace(/[^\d+]/g, '').trim();
}

function normalizePermissions(
  role: string,
  rawJsonOrObj?: string | Partial<UserPermissionsMap> | null,
  fallback: UserPermissionsMap = DEFAULT_WORKER_PERMISSIONS
): UserPermissionsMap {
  if (role === 'admin') {
    return { ...ALL_ADMIN_PERMISSIONS };
  }
  let parsed: Partial<UserPermissionsMap> = {};
  if (typeof rawJsonOrObj === 'string' && rawJsonOrObj.trim()) {
    try {
      parsed = JSON.parse(rawJsonOrObj) as Partial<UserPermissionsMap>;
    } catch {
      parsed = {};
    }
  } else if (rawJsonOrObj && typeof rawJsonOrObj === 'object') {
    parsed = rawJsonOrObj;
  }
  return {
    can_sell: true,
    can_view_movement:
      parsed.can_view_movement !== undefined ? Boolean(parsed.can_view_movement) : fallback.can_view_movement,
    can_refund: parsed.can_refund !== undefined ? Boolean(parsed.can_refund) : fallback.can_refund,
    can_view_products:
      parsed.can_view_products !== undefined ? Boolean(parsed.can_view_products) : fallback.can_view_products,
    can_view_closing:
      parsed.can_view_closing !== undefined ? Boolean(parsed.can_view_closing) : fallback.can_view_closing,
    can_view_expenses:
      parsed.can_view_expenses !== undefined ? Boolean(parsed.can_view_expenses) : fallback.can_view_expenses,
    can_view_customers:
      parsed.can_view_customers !== undefined ? Boolean(parsed.can_view_customers) : fallback.can_view_customers,
    can_view_reports:
      parsed.can_view_reports !== undefined ? Boolean(parsed.can_view_reports) : fallback.can_view_reports,
  };
}

const SCRYPT_PREFIX = 'scrypt$';

function isHashedPin(stored: string): boolean {
  return typeof stored === 'string' && stored.startsWith(SCRYPT_PREFIX) && stored.split('$').length === 3;
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

function verifyStoredPin(plainPin: string, storedPin: string): boolean {
  if (!plainPin || !storedPin) return false;
  if (isHashedPin(storedPin)) {
    const [, salt, hashHex] = storedPin.split('$');
    if (!salt || !hashHex) return false;
    try {
      const derived = crypto.scryptSync(plainPin, salt, 64);
      const expected = Buffer.from(hashHex, 'hex');
      return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  const a = Buffer.from(plainPin, 'utf8');
  const b = Buffer.from(storedPin, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function toDirhams(v: number): number {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * 100);
}

function fromDirhams(dirhams: number): number {
  return Math.round(dirhams) / 100;
}

function roundMoney(v: number): number {
  return fromDirhams(toDirhams(v));
}

function nowIsoLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function todayDateStr(): string {
  return nowIsoLocal().slice(0, 10);
}

function resolveWasmPath(): string {
  const candidates = [
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      return p;
    }
  }
  return require.resolve('sql.js/dist/sql-wasm.wasm');
}

export class CafeDatabase {
  private db!: SqlJsDatabase;
  private SQL!: Awaited<ReturnType<typeof initSqlJs>>;
  private ctx: DbContext;
  private closed = false;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    const backupsDir = path.join(dataDir, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    this.ctx = {
      dbPath: path.join(dataDir, 'kafi-alkhat.sqlite'),
      backupsDir,
    };
  }

  getContext(): DbContext {
    return this.ctx;
  }

  async init(): Promise<void> {
    const wasmPath = resolveWasmPath();
    this.SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (fs.existsSync(this.ctx.dbPath)) {
      const fileBuffer = fs.readFileSync(this.ctx.dbPath);
      this.db = new this.SQL.Database(fileBuffer);
    } else {
      this.db = new this.SQL.Database();
    }

    this.createSchema();
    this.migrateSchema();
    this.seedDefaults();
    this.ensureOpenShift();
    this.persist();
    this.createDailyAutoBackup();
  }

  close(): void {
    if (this.db && !this.closed) {
      this.closed = true;
      this.persist();
      this.db.close();
    }
  }

  private persist(): void {
    const data = this.db.export();
    const tmpPath = `${this.ctx.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.ctx.dbPath);
  }

  private createDailyAutoBackup(): void {
    try {
      const todayFile = path.join(this.ctx.backupsDir, `kafi-alkhat-${todayDateStr()}.sqlite`);
      if (!fs.existsSync(todayFile) && fs.existsSync(this.ctx.dbPath)) {
        fs.copyFileSync(this.ctx.dbPath, todayFile);
      }
      // Keep last 30 backups
      const files = fs
        .readdirSync(this.ctx.backupsDir)
        .filter((f) => f.endsWith('.sqlite'))
        .sort()
        .reverse();
      for (const old of files.slice(30)) {
        fs.unlinkSync(path.join(this.ctx.backupsDir, old));
      }
    } catch {
      // Non-fatal backup error
    }
  }

  private all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  private get<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | undefined {
    const rows = this.all<T>(sql, params);
    return rows[0];
  }

  private run(sql: string, params: SqlValue[] = []): number {
    this.db.run(sql, params);
    const res = this.get<{ id: number }>('SELECT last_insert_rowid() as id');
    return Number(res?.id || 0);
  }

  private inTransaction<T>(fn: () => T): T {
    this.db.run('BEGIN TRANSACTION');
    try {
      const res = fn();
      this.db.run('COMMIT');
      return res;
    } catch (err) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // ignore rollback error if transaction wasn't active
      }
      throw err;
    }
  }

  private createSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'cashier',
        pin TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        permissions_json TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT '☕',
        color TEXT NOT NULL DEFAULT '#B45309',
        sort_order INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id TEXT NOT NULL,
        name TEXT NOT NULL,
        price REAL NOT NULL DEFAULT 0,
        cost_price REAL NOT NULL DEFAULT 0,
        track_stock INTEGER NOT NULL DEFAULT 0,
        stock_qty REAL NOT NULL DEFAULT 0,
        low_stock_threshold REAL NOT NULL DEFAULT 5,
        icon TEXT NOT NULL DEFAULT '☕',
        barcode TEXT NOT NULL DEFAULT '',
        available INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id)
      );

      CREATE TABLE IF NOT EXISTS shifts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        opened_at TEXT NOT NULL,
        closed_at TEXT,
        opened_by TEXT NOT NULL DEFAULT 'المدير',
        closed_by TEXT NOT NULL DEFAULT '',
        opening_cash REAL NOT NULL DEFAULT 0,
        closing_cash_counted REAL,
        expected_cash REAL NOT NULL DEFAULT 0,
        cash_difference REAL NOT NULL DEFAULT 0,
        total_sales REAL NOT NULL DEFAULT 0,
        total_cost REAL NOT NULL DEFAULT 0,
        total_expenses REAL NOT NULL DEFAULT 0,
        cash_expenses REAL NOT NULL DEFAULT 0,
        total_discounts REAL NOT NULL DEFAULT 0,
        cash_sales REAL NOT NULL DEFAULT 0,
        card_sales REAL NOT NULL DEFAULT 0,
        credit_sales REAL NOT NULL DEFAULT 0,
        debt_payments_cash REAL NOT NULL DEFAULT 0,
        debt_payments_card REAL NOT NULL DEFAULT 0,
        net_profit REAL NOT NULL DEFAULT 0,
        orders_count INTEGER NOT NULL DEFAULT 0,
        voided_count INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        snapshot_json TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        balance REAL NOT NULL DEFAULT 0,
        credit_limit REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice_no TEXT NOT NULL UNIQUE,
        shift_id INTEGER NOT NULL,
        order_type TEXT NOT NULL DEFAULT 'takeaway',
        table_no INTEGER,
        customer_id INTEGER,
        customer_name TEXT NOT NULL DEFAULT '',
        subtotal REAL NOT NULL DEFAULT 0,
        discount_type TEXT NOT NULL DEFAULT 'fixed',
        discount_value REAL NOT NULL DEFAULT 0,
        discount_amount REAL NOT NULL DEFAULT 0,
        total REAL NOT NULL DEFAULT 0,
        total_cost REAL NOT NULL DEFAULT 0,
        profit REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        amount_paid REAL NOT NULL DEFAULT 0,
        change_amount REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'completed',
        void_reason TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        cashier_id INTEGER,
        cashier_name TEXT NOT NULL DEFAULT 'المدير',
        cashier_phone TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (shift_id) REFERENCES shifts(id),
        FOREIGN KEY (customer_id) REFERENCES customers(id)
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        category_id TEXT NOT NULL DEFAULT '',
        category_name TEXT NOT NULL DEFAULT '',
        qty REAL NOT NULL DEFAULT 1,
        unit_price REAL NOT NULL DEFAULT 0,
        unit_cost REAL NOT NULL DEFAULT 0,
        line_total REAL NOT NULL DEFAULT 0,
        line_cost REAL NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (order_id) REFERENCES orders(id)
      );

      CREATE TABLE IF NOT EXISTS held_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        order_type TEXT NOT NULL DEFAULT 'dine_in',
        table_no INTEGER,
        customer_id INTEGER,
        discount_type TEXT NOT NULL DEFAULT 'fixed',
        discount_value REAL NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        items_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shift_id INTEGER NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        payment_source TEXT NOT NULL DEFAULT 'drawer_cash',
        notes TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL DEFAULT 'المدير',
        created_at TEXT NOT NULL,
        FOREIGN KEY (shift_id) REFERENCES shifts(id)
      );

      CREATE TABLE IF NOT EXISTS debt_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        shift_id INTEGER NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        notes TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL DEFAULT 'المدير',
        created_at TEXT NOT NULL,
        FOREIGN KEY (customer_id) REFERENCES customers(id),
        FOREIGN KEY (shift_id) REFERENCES shifts(id)
      );

      CREATE TABLE IF NOT EXISTS returns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        return_no TEXT NOT NULL UNIQUE,
        order_id INTEGER NOT NULL,
        invoice_no TEXT NOT NULL,
        shift_id INTEGER NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        total_refund REAL NOT NULL DEFAULT 0,
        total_cost_refund REAL NOT NULL DEFAULT 0,
        reason TEXT NOT NULL DEFAULT '',
        cashier_id INTEGER,
        cashier_name TEXT NOT NULL DEFAULT '',
        cashier_phone TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id),
        FOREIGN KEY (shift_id) REFERENCES shifts(id)
      );

      CREATE TABLE IF NOT EXISTS return_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        return_id INTEGER NOT NULL,
        order_item_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        category_id TEXT NOT NULL DEFAULT '',
        category_name TEXT NOT NULL DEFAULT '',
        qty REAL NOT NULL DEFAULT 1,
        unit_price REAL NOT NULL DEFAULT 0,
        unit_cost REAL NOT NULL DEFAULT 0,
        line_refund REAL NOT NULL DEFAULT 0,
        line_cost REAL NOT NULL DEFAULT 0,
        FOREIGN KEY (return_id) REFERENCES returns(id),
        FOREIGN KEY (order_item_id) REFERENCES order_items(id)
      );

      CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);
      CREATE INDEX IF NOT EXISTS idx_orders_shift ON orders(shift_id);
      CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
      CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
      CREATE INDEX IF NOT EXISTS idx_returns_shift ON returns(shift_id);
      CREATE INDEX IF NOT EXISTS idx_returns_order ON returns(order_id);
      CREATE INDEX IF NOT EXISTS idx_return_items_order_item ON return_items(order_item_id);
      CREATE INDEX IF NOT EXISTS idx_expenses_shift ON expenses(shift_id);
      CREATE INDEX IF NOT EXISTS idx_debt_payments_customer ON debt_payments(customer_id);
    `);
  }

  private migrateSchema(): void {
    // Ensure v1.0.0 -> v1.1.0 -> v1.2.0 columns exist cleanly
    const userCols = this.all<{ name: string }>('PRAGMA table_info(users)').map((c) => c.name);
    if (!userCols.includes('phone')) {
      this.db.run("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
    }
    if (!userCols.includes('permissions_json')) {
      this.db.run("ALTER TABLE users ADD COLUMN permissions_json TEXT NOT NULL DEFAULT ''");
    }

    const orderCols = this.all<{ name: string }>('PRAGMA table_info(orders)').map((c) => c.name);
    if (!orderCols.includes('cashier_id')) {
      this.db.run('ALTER TABLE orders ADD COLUMN cashier_id INTEGER');
    }
    if (!orderCols.includes('cashier_phone')) {
      this.db.run("ALTER TABLE orders ADD COLUMN cashier_phone TEXT NOT NULL DEFAULT ''");
    }

    // Backfill default admin phone on upgraded databases if empty
    const adminNoPhone = this.get<{ id: number }>(
      "SELECT id FROM users WHERE role = 'admin' AND (phone IS NULL OR phone = '') ORDER BY id ASC LIMIT 1"
    );
    if (adminNoPhone) {
      const taken = this.get('SELECT id FROM users WHERE phone = ?', ['0910000000']);
      if (!taken) {
        this.db.run('UPDATE users SET phone = ? WHERE id = ?', ['0910000000', adminNoPhone.id]);
      }
    }

    // Migrate old default admin PIN '1234' -> '1345' (client's '2' key is broken on their POS PC!)
    // and upgrade any legacy plaintext PINs in place to salted scrypt hashes without changing user PINs.
    const allUsers = this.all<{ id: number; role: string; pin: string }>('SELECT id, role, pin FROM users');
    for (const u of allUsers) {
      const storedPin = String(u.pin || '');
      if (u.role === 'admin' && verifyStoredPin('1234', storedPin)) {
        this.db.run('UPDATE users SET pin = ? WHERE id = ?', [hashPin('1345'), u.id]);
      } else if (storedPin && !isHashedPin(storedPin)) {
        this.db.run('UPDATE users SET pin = ? WHERE id = ?', [hashPin(storedPin), u.id]);
      }
    }

    // Backfill default cashier phone on upgraded databases if empty
    const cashierNoPhone = this.get<{ id: number }>(
      "SELECT id FROM users WHERE role = 'cashier' AND (phone IS NULL OR phone = '') ORDER BY id ASC LIMIT 1"
    );
    if (cashierNoPhone) {
      const taken = this.get('SELECT id FROM users WHERE phone = ?', ['0910000001']);
      if (!taken) {
        this.db.run('UPDATE users SET phone = ? WHERE id = ?', ['0910000001', cashierNoPhone.id]);
      }
    }

    // Enforce mandatory login setting on v1.1.0+
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('require_pin', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'"
    );
  }

  private seedDefaults(): void {
    // Seed settings
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      const existing = this.get('SELECT key FROM settings WHERE key = ?', [k]);
      if (!existing) {
        this.db.run('INSERT INTO settings (key, value) VALUES (?, ?)', [k, v]);
      }
    }

    // Seed default admin with PIN '1345' (no digit '2'), stored as salted scrypt hash
    const userCount = Number(this.get<{ c: number }>('SELECT COUNT(*) as c FROM users')?.c || 0);
    if (userCount === 0) {
      const now = nowIsoLocal();
      this.db.run(
        'INSERT INTO users (name, phone, role, pin, active, permissions_json, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        [
          'صاحب القهوة (المدير)',
          '0910000000',
          'admin',
          hashPin('1345'),
          JSON.stringify(ALL_ADMIN_PERMISSIONS),
          now,
        ]
      );
    }

    // Seed categories
    const catCount = Number(this.get<{ c: number }>('SELECT COUNT(*) as c FROM categories')?.c || 0);
    if (catCount === 0) {
      for (const cat of INITIAL_CATEGORIES) {
        this.db.run(
          'INSERT INTO categories (id, name, icon, color, sort_order, active) VALUES (?, ?, ?, ?, ?, 1)',
          [cat.id, cat.name, cat.icon, cat.color, cat.sort_order]
        );
      }
    }

    // Seed products
    const prodCount = Number(this.get<{ c: number }>('SELECT COUNT(*) as c FROM products')?.c || 0);
    if (prodCount === 0) {
      const now = nowIsoLocal();
      for (const p of INITIAL_PRODUCTS) {
        this.db.run(
          `INSERT INTO products
            (category_id, name, price, cost_price, track_stock, stock_qty, low_stock_threshold, icon, barcode, available, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, 0, 5, ?, '', 1, ?, ?, ?)`,
          [p.category_id, p.name, p.price, p.cost_price, p.icon, p.sort_order, now, now]
        );
      }
    }
  }

  private ensureOpenShift(): number {
    const open = this.get<{ id: number }>('SELECT id FROM shifts WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1');
    if (open) return Number(open.id);
    const id = this.run(
      'INSERT INTO shifts (opened_at, opened_by, opening_cash) VALUES (?, ?, 0)',
      [nowIsoLocal(), 'المدير']
    );
    return id;
  }

  // ==================== SETTINGS ====================
  getSettings(): Record<string, unknown> {
    const rows = this.all<{ key: string; value: string }>('SELECT key, value FROM settings');
    const map: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return {
      cafe_name: map.cafe_name,
      cafe_phone: map.cafe_phone,
      cafe_address: map.cafe_address,
      receipt_footer: map.receipt_footer,
      currency: map.currency || 'د.ل',
      receipt_width: map.receipt_width === '58mm' ? '58mm' : '80mm',
      receipt_printer: map.receipt_printer || '',
      kitchen_printer: map.kitchen_printer || '',
      silent_print: map.silent_print !== 'false',
      auto_print_receipt: map.auto_print_receipt === 'true',
      auto_print_kitchen: map.auto_print_kitchen === 'true',
      tables_count: Math.max(1, Number(map.tables_count || 12)),
      theme: map.theme === 'dark' ? 'dark' : 'light',
      require_pin: map.require_pin === 'true',
      github_owner: map.github_owner || 'tekkenimp-cloud',
      github_repo: map.github_repo || 'kafi-alkhat-pos',
    };
  }

  updateSettings(partial: Record<string, unknown>): Record<string, unknown> {
    const allowed = [
      'cafe_name',
      'cafe_phone',
      'cafe_address',
      'receipt_footer',
      'currency',
      'receipt_width',
      'receipt_printer',
      'kitchen_printer',
      'silent_print',
      'auto_print_receipt',
      'auto_print_kitchen',
      'tables_count',
      'theme',
      'require_pin',
      'github_owner',
      'github_repo',
    ];
    for (const key of allowed) {
      if (key in partial && partial[key] !== undefined) {
        const val = String(partial[key]);
        this.db.run(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          [key, val]
        );
      }
    }
    this.persist();
    return this.getSettings();
  }

  // ==================== USERS & AUTH & PERMISSIONS ====================
  getDefaultWorkerPermissions(): UserPermissionsMap {
    const row = this.get<{ value: string }>("SELECT value FROM settings WHERE key = 'default_worker_permissions'");
    return normalizePermissions('cashier', row?.value, DEFAULT_WORKER_PERMISSIONS);
  }

  updateDefaultWorkerPermissions(perms: Partial<UserPermissionsMap>): UserPermissionsMap {
    const normalized = normalizePermissions('cashier', perms, this.getDefaultWorkerPermissions());
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('default_worker_permissions', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [JSON.stringify(normalized)]
    );
    this.persist();
    return normalized;
  }

  private formatUserRow(u: Record<string, unknown>): Record<string, unknown> {
    const role = String(u.role || 'cashier');
    const perms = normalizePermissions(role, String(u.permissions_json || ''), this.getDefaultWorkerPermissions());
    return {
      id: Number(u.id),
      name: String(u.name),
      phone: String(u.phone || ''),
      role,
      active: Boolean(u.active),
      permissions: perms,
      created_at: String(u.created_at || ''),
    };
  }

  getUserById(id: number): Record<string, unknown> | null {
    const row = this.get<Record<string, unknown>>(
      'SELECT id, name, phone, role, active, permissions_json, created_at FROM users WHERE id = ?',
      [id]
    );
    if (!row) return null;
    return this.formatUserRow(row);
  }

  listPublicUsers(): Array<Record<string, unknown>> {
    return this.all(
      "SELECT id, name, phone, role FROM users WHERE active = 1 ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id ASC"
    );
  }

  hasDefaultAdminCredentials(): boolean {
    const def = this.get<{ pin: string }>(
      "SELECT pin FROM users WHERE role = 'admin' AND phone = '0910000000' AND active = 1"
    );
    if (!def) return false;
    return verifyStoredPin('1345', String(def.pin || ''));
  }

  listUsers(): Array<Record<string, unknown>> {
    return this.all<Record<string, unknown>>(
      "SELECT id, name, phone, role, active, permissions_json, created_at FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id ASC"
    ).map((u) => this.formatUserRow(u));
  }

  verifyPin(pin: string): Record<string, unknown> | null {
    const clean = String(pin || '').trim();
    if (!clean) return null;
    const users = this.all<Record<string, unknown>>(
      'SELECT id, name, phone, role, pin, active, permissions_json, created_at FROM users WHERE active = 1'
    );
    for (const user of users) {
      const storedPin = String(user.pin || '');
      if (verifyStoredPin(clean, storedPin)) {
        if (!isHashedPin(storedPin)) {
          this.db.run('UPDATE users SET pin = ? WHERE id = ?', [hashPin(clean), Number(user.id)]);
          this.persist();
        }
        return this.formatUserRow(user);
      }
    }
    return null;
  }

  loginUser(phone: string, pin: string): Record<string, unknown> {
    const cleanPhone = normalizePhone(phone);
    const cleanPin = String(pin || '').trim();
    if (!cleanPhone) throw new Error('يرجى إدخال رقم الهاتف');
    if (!cleanPin) throw new Error('يرجى إدخال الرمز السري');

    const user = this.get<Record<string, unknown>>(
      'SELECT id, name, phone, role, pin, active, permissions_json, created_at FROM users WHERE phone = ?',
      [cleanPhone]
    );
    if (!user) {
      throw new Error('رقم الهاتف غير مسجل — يمكنك إنشاء حساب جديد');
    }
    if (!user.active) {
      throw new Error('هذا الحساب موقوف أو بانتظار موافقة المدير — راجع مدير الكافي');
    }
    const storedPin = String(user.pin || '');
    if (!verifyStoredPin(cleanPin, storedPin)) {
      throw new Error('الرمز السري غير صحيح');
    }
    // Transparently upgrade any legacy plaintext PIN on login
    if (!isHashedPin(storedPin)) {
      this.db.run('UPDATE users SET pin = ? WHERE id = ?', [hashPin(cleanPin), Number(user.id)]);
      this.persist();
    }
    return this.formatUserRow(user);
  }

  registerWorkerAccount(input: RegisterWorkerInput): Record<string, unknown> {
    const name = String(input.name || '').trim();
    const phone = normalizePhone(input.phone);
    const pin = String(input.pin || '').trim();

    if (!name || name.length < 2) throw new Error('يرجى كتابة اسم العامل بشكل صحيح');
    if (phone.length < 7) throw new Error('يرجى إدخال رقم هاتف صحيح (7 أرقام على الأقل)');
    if (pin.length < 4) throw new Error('الرمز السري يجب أن يكون 4 أرقام أو أحرف على الأقل');

    const exists = this.get<{ id: number }>('SELECT id FROM users WHERE phone = ?', [phone]);
    if (exists) {
      throw new Error('رقم الهاتف مسجّل مسبقاً — استخدم شاشة تسجيل الدخول');
    }

    const defaultPerms = this.getDefaultWorkerPermissions();
    // Self-registered accounts start inactive (pending manager approval)
    const id = this.run(
      'INSERT INTO users (name, phone, role, pin, active, permissions_json, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
      [name, phone, 'cashier', hashPin(pin), JSON.stringify(defaultPerms), nowIsoLocal()]
    );
    this.persist();
    return this.getUserById(id)!;
  }

  saveUser(input: UserInput): Record<string, unknown> {
    const name = String(input.name || '').trim();
    const phone = normalizePhone(input.phone);
    const pin = String(input.pin || '').trim();
    if (!name) throw new Error('يرجى إدخال اسم المستخدم');
    if (phone.length < 7) throw new Error('يرجى إدخال رقم هاتف صحيح (7 أرقام على الأقل)');
    if (!input.id && pin.length < 4) {
      throw new Error('الرمز السري يجب أن يكون 4 أرقام على الأقل');
    }
    if (input.id && pin && pin.length < 4) {
      throw new Error('الرمز السري يجب أن يكون 4 أرقام على الأقل');
    }

    const phoneConflict = this.get<{ id: number }>('SELECT id FROM users WHERE phone = ? AND id != ?', [
      phone,
      input.id || -1,
    ]);
    if (phoneConflict) throw new Error('رقم الهاتف هذا مسجل لحساب آخر');

    if (input.id) {
      // Prevent disabling or demoting the last active admin
      if (input.role !== 'admin' || input.active === false) {
        const otherAdmins = Number(
          this.get<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND active = 1 AND id != ?", [
            input.id,
          ])?.c || 0
        );
        const cur = this.get<{ role: string }>('SELECT role FROM users WHERE id = ?', [input.id]);
        if (cur?.role === 'admin' && otherAdmins === 0) {
          throw new Error('لا يمكن تعطيل أو تغيير صلاحية آخر حساب مدير نشط');
        }
      }
      const existing = this.get<{ permissions_json: string }>('SELECT permissions_json FROM users WHERE id = ?', [
        input.id,
      ]);
      const basePerms = normalizePermissions(
        input.role,
        existing?.permissions_json,
        this.getDefaultWorkerPermissions()
      );
      const nextPerms = input.permissions
        ? normalizePermissions(input.role, { ...basePerms, ...input.permissions }, basePerms)
        : basePerms;

      if (pin) {
        this.db.run(
          'UPDATE users SET name = ?, phone = ?, role = ?, pin = ?, active = ?, permissions_json = ? WHERE id = ?',
          [
            name,
            phone,
            input.role,
            hashPin(pin),
            input.active === false ? 0 : 1,
            JSON.stringify(nextPerms),
            input.id,
          ]
        );
      } else {
        this.db.run(
          'UPDATE users SET name = ?, phone = ?, role = ?, active = ?, permissions_json = ? WHERE id = ?',
          [
            name,
            phone,
            input.role,
            input.active === false ? 0 : 1,
            JSON.stringify(nextPerms),
            input.id,
          ]
        );
      }
      this.persist();
      return this.getUserById(input.id)!;
    }

    const perms = normalizePermissions(input.role, input.permissions, this.getDefaultWorkerPermissions());
    const id = this.run(
      'INSERT INTO users (name, phone, role, pin, active, permissions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, phone, input.role, hashPin(pin), input.active === false ? 0 : 1, JSON.stringify(perms), nowIsoLocal()]
    );
    this.persist();
    return this.getUserById(id)!;
  }

  updateUserPermissions(userId: number, permissions: Partial<UserPermissionsMap>): Record<string, unknown> {
    const row = this.get<Record<string, unknown>>(
      'SELECT id, name, phone, role, active, permissions_json, created_at FROM users WHERE id = ?',
      [userId]
    );
    if (!row) throw new Error('الحساب غير موجود');
    const role = String(row.role);
    const curPerms = normalizePermissions(role, String(row.permissions_json || ''), this.getDefaultWorkerPermissions());
    const nextPerms = normalizePermissions(role, { ...curPerms, ...permissions }, curPerms);
    this.db.run('UPDATE users SET permissions_json = ? WHERE id = ?', [JSON.stringify(nextPerms), userId]);
    this.persist();
    return this.getUserById(userId)!;
  }

  deleteUser(id: number): void {
    const admins = Number(
      this.get<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND active = 1 AND id != ?", [id])
        ?.c || 0
    );
    const target = this.get<{ role: string }>('SELECT role FROM users WHERE id = ?', [id]);
    if (target?.role === 'admin' && admins === 0) {
      throw new Error('لا يمكن حذف آخر حساب مدير في المنظومة');
    }
    this.db.run('DELETE FROM users WHERE id = ?', [id]);
    this.persist();
  }

  // ==================== CATEGORIES ====================
  listCategories(): Array<Record<string, unknown>> {
    return this.all(`
      SELECT c.*, COUNT(p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      WHERE c.active = 1
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.name ASC
    `).map((c) => ({
      ...c,
      active: Boolean(c.active),
      product_count: Number(c.product_count || 0),
    }));
  }

  saveCategory(input: CategoryInput): Record<string, unknown> {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('يرجى إدخال اسم القسم');
    const icon = input.icon || '☕';
    const color = input.color || '#B45309';

    if (input.id) {
      this.db.run('UPDATE categories SET name = ?, icon = ?, color = ?, sort_order = COALESCE(?, sort_order) WHERE id = ?', [
        name,
        icon,
        color,
        input.sort_order ?? null,
        input.id,
      ]);
      this.persist();
      return this.get('SELECT * FROM categories WHERE id = ?', [input.id])!;
    }
    const maxSort = Number(this.get<{ m: number }>('SELECT MAX(sort_order) as m FROM categories')?.m || 0);
    const id = `cat-${Date.now()}`;
    this.db.run(
      'INSERT INTO categories (id, name, icon, color, sort_order, active) VALUES (?, ?, ?, ?, ?, 1)',
      [id, name, icon, color, input.sort_order ?? maxSort + 1]
    );
    this.persist();
    return this.get('SELECT * FROM categories WHERE id = ?', [id])!;
  }

  deleteCategory(id: string): void {
    const count = Number(this.get<{ c: number }>('SELECT COUNT(*) as c FROM products WHERE category_id = ?', [id])?.c || 0);
    if (count > 0) {
      throw new Error('لا يمكن حذف قسم يحتوي على منتجات — انقل المنتجات أولاً أو احذفها');
    }
    this.db.run('DELETE FROM categories WHERE id = ?', [id]);
    this.persist();
  }

  // ==================== PRODUCTS ====================
  listProducts(): Array<Record<string, unknown>> {
    return this.all(`
      SELECT p.*, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY c.sort_order ASC, p.sort_order ASC, p.id ASC
    `).map((p) => ({
      ...p,
      price: roundMoney(Number(p.price)),
      cost_price: roundMoney(Number(p.cost_price)),
      stock_qty: Number(p.stock_qty || 0),
      low_stock_threshold: Number(p.low_stock_threshold || 5),
      track_stock: Boolean(p.track_stock),
      available: Boolean(p.available),
    }));
  }

  saveProduct(input: ProductInput): Record<string, unknown> {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('يرجى إدخال اسم المنتج');
    if (!input.category_id) throw new Error('يرجى اختيار القسم');
    const price = roundMoney(Number(input.price));
    const cost_price = roundMoney(Number(input.cost_price || 0));
    if (price < 0) throw new Error('سعر البيع يجب أن يكون رقماً موجباً');
    if (cost_price < 0) throw new Error('سعر الجملة يجب أن يكون رقماً موجباً');

    const now = nowIsoLocal();
    const trackStock = input.track_stock ? 1 : 0;
    const stockQty = Number(input.stock_qty || 0);
    const lowStock = Number(input.low_stock_threshold ?? 5);
    const icon = input.icon || '☕';
    const barcode = String(input.barcode || '').trim();
    const available = input.available === false ? 0 : 1;

    if (input.id) {
      this.db.run(
        `UPDATE products
         SET category_id = ?, name = ?, price = ?, cost_price = ?,
             track_stock = ?, stock_qty = ?, low_stock_threshold = ?,
             icon = ?, barcode = ?, available = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.category_id,
          name,
          price,
          cost_price,
          trackStock,
          stockQty,
          lowStock,
          icon,
          barcode,
          available,
          now,
          input.id,
        ]
      );
      this.persist();
      return this.listProducts().find((x) => Number(x.id) === Number(input.id))!;
    }

    const maxSort = Number(
      this.get<{ m: number }>('SELECT MAX(sort_order) as m FROM products WHERE category_id = ?', [input.category_id])?.m || 0
    );
    const id = this.run(
      `INSERT INTO products
        (category_id, name, price, cost_price, track_stock, stock_qty, low_stock_threshold, icon, barcode, available, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.category_id,
        name,
        price,
        cost_price,
        trackStock,
        stockQty,
        lowStock,
        icon,
        barcode,
        available,
        input.sort_order ?? maxSort + 1,
        now,
        now,
      ]
    );
    this.persist();
    return this.listProducts().find((x) => Number(x.id) === id)!;
  }

  bulkUpdateProductCosts(updates: Array<{ id: number; cost_price: number; price?: number }>): number {
    const now = nowIsoLocal();
    let count = 0;
    for (const item of updates) {
      const cost = roundMoney(Math.max(0, Number(item.cost_price || 0)));
      if (item.price !== undefined) {
        const price = roundMoney(Math.max(0, Number(item.price || 0)));
        this.db.run('UPDATE products SET cost_price = ?, price = ?, updated_at = ? WHERE id = ?', [
          cost,
          price,
          now,
          item.id,
        ]);
      } else {
        this.db.run('UPDATE products SET cost_price = ?, updated_at = ? WHERE id = ?', [cost, now, item.id]);
      }
      count++;
    }
    this.persist();
    return count;
  }

  deleteProduct(id: number): void {
    this.db.run('DELETE FROM products WHERE id = ?', [id]);
    this.persist();
  }

  // ==================== HELD ORDERS / TABLES ====================
  listHeldOrders(): Array<Record<string, unknown>> {
    return this.all('SELECT * FROM held_orders ORDER BY updated_at DESC').map((h) => ({
      ...h,
      table_no: h.table_no !== null && h.table_no !== undefined ? Number(h.table_no) : null,
      customer_id: h.customer_id !== null && h.customer_id !== undefined ? Number(h.customer_id) : null,
      discount_value: Number(h.discount_value || 0),
      items: JSON.parse(String(h.items_json || '[]')),
    }));
  }

  saveHeldOrder(input: HeldOrderInput): Record<string, unknown> {
    if (!input.items || input.items.length === 0) {
      throw new Error('لا يمكن تعليق طلب فارغ');
    }
    const now = nowIsoLocal();
    const itemsJson = JSON.stringify(input.items);

    // If holding for a table, replace any existing open order on that same table
    let targetId = input.id;
    if (!targetId && input.order_type === 'dine_in' && input.table_no) {
      const existingTable = this.get<{ id: number }>(
        "SELECT id FROM held_orders WHERE order_type = 'dine_in' AND table_no = ?",
        [input.table_no]
      );
      if (existingTable) targetId = Number(existingTable.id);
    }

    if (targetId) {
      this.db.run(
        `UPDATE held_orders
         SET label = ?, order_type = ?, table_no = ?, customer_id = ?,
             discount_type = ?, discount_value = ?, notes = ?, items_json = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.label,
          input.order_type,
          input.table_no ?? null,
          input.customer_id ?? null,
          input.discount_type || 'fixed',
          Number(input.discount_value || 0),
          input.notes || '',
          itemsJson,
          now,
          targetId,
        ]
      );
      this.persist();
      return this.listHeldOrders().find((x) => Number(x.id) === targetId)!;
    }

    const id = this.run(
      `INSERT INTO held_orders
        (label, order_type, table_no, customer_id, discount_type, discount_value, notes, items_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.label,
        input.order_type,
        input.table_no ?? null,
        input.customer_id ?? null,
        input.discount_type || 'fixed',
        Number(input.discount_value || 0),
        input.notes || '',
        itemsJson,
        now,
      ]
    );
    this.persist();
    return this.listHeldOrders().find((x) => Number(x.id) === id)!;
  }

  deleteHeldOrder(id: number): void {
    this.db.run('DELETE FROM held_orders WHERE id = ?', [id]);
    this.persist();
  }

  // ==================== ORDERS ====================
  private generateInvoiceNo(): string {
    const seqRow = this.get<{ value: string }>("SELECT value FROM settings WHERE key = 'last_invoice_seq'");
    const nextSeq = Number(seqRow?.value || 0) + 1;
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('last_invoice_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [String(nextSeq)]
    );
    const d = todayDateStr().replace(/-/g, '');
    return `KH-${d}-${String(nextSeq).padStart(4, '0')}`;
  }

  createOrder(input: CreateOrderInput): Record<string, unknown> {
    if (!input.items || input.items.length === 0) {
      throw new Error('السلة فارغة — أضف منتجاً واحداً على الأقل');
    }
    if (input.payment_method === 'credit' && !input.customer_id) {
      throw new Error('يرجى اختيار الزبون عند البيع على الحساب (آجل)');
    }

    const now = nowIsoLocal();
    const requestedStockByProduct = new Map<number, number>();

    // Validate quantities, read authoritative price/cost from products table, and check stock
    const normalizedItems = input.items.map((item) => {
      const rawQty = Number(item.qty);
      if (!Number.isFinite(rawQty) || rawQty <= 0) {
        throw new Error('الكمية يجب أن تكون رقماً موجباً أكبر من صفر');
      }
      const qty = roundMoney(rawQty);
      if (qty <= 0) {
        throw new Error('الكمية يجب أن تكون أكبر من صفر');
      }

      const dbProd = this.get<{
        id: number;
        name: string;
        category_id: string;
        category_name: string | null;
        price: number;
        cost_price: number;
        track_stock: number;
        stock_qty: number;
      }>(
        `SELECT p.id, p.name, p.category_id, c.name as category_name, p.price, p.cost_price, p.track_stock, p.stock_qty
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?`,
        [item.product_id]
      );
      if (!dbProd) {
        throw new Error(`المنتج غير موجود في القائمة (رقم ${item.product_id})`);
      }

      const unit_price = roundMoney(Number(dbProd.price));
      const unit_cost = roundMoney(Number(dbProd.cost_price));
      const trackStock = Boolean(dbProd.track_stock);
      if (trackStock) {
        const totalForProd = roundMoney((requestedStockByProduct.get(dbProd.id) || 0) + qty);
        requestedStockByProduct.set(dbProd.id, totalForProd);
        if (totalForProd > Number(dbProd.stock_qty) + 1e-6) {
          throw new Error(
            `الكمية المطلوبة من "${dbProd.name}" (${totalForProd}) أكبر من المخزون المتوفر (${Number(dbProd.stock_qty)})`
          );
        }
      }

      return {
        ...item,
        product_name: String(dbProd.name),
        category_id: String(dbProd.category_id || item.category_id || ''),
        category_name: String(dbProd.category_name || item.category_name || ''),
        qty,
        unit_price,
        unit_cost,
        line_total: fromDirhams(toDirhams(qty * unit_price)),
        line_cost: fromDirhams(toDirhams(qty * unit_cost)),
        track_stock: trackStock,
      };
    });

    const subtotalDirhams = normalizedItems.reduce((sum, i) => sum + toDirhams(i.line_total), 0);
    const subtotal = fromDirhams(subtotalDirhams);
    const discountType = input.discount_type || 'fixed';
    const rawDiscount = Number(input.discount_value || 0);
    const discountValue = Number.isFinite(rawDiscount) && rawDiscount > 0 ? rawDiscount : 0;
    let discountDirhams =
      discountType === 'percent'
        ? Math.round((subtotalDirhams * Math.min(100, discountValue)) / 100)
        : toDirhams(discountValue);
    if (discountDirhams > subtotalDirhams) discountDirhams = subtotalDirhams;
    const discountAmount = fromDirhams(discountDirhams);

    const total = fromDirhams(subtotalDirhams - discountDirhams);
    const totalCost = fromDirhams(normalizedItems.reduce((sum, i) => sum + toDirhams(i.line_cost), 0));
    const profit = fromDirhams(toDirhams(total) - toDirhams(totalCost));

    let customerName = input.customer_name || '';
    if (input.customer_id) {
      const cust = this.get<{ name: string; balance: number; credit_limit: number }>(
        'SELECT name, balance, credit_limit FROM customers WHERE id = ?',
        [input.customer_id]
      );
      if (!cust) throw new Error('الزبون غير موجود');
      customerName = cust.name;
      if (input.payment_method === 'credit' && cust.credit_limit > 0 && cust.balance + total > cust.credit_limit) {
        throw new Error(`تجاوز الحد الائتماني للزبون (${cust.credit_limit} د.ل)`);
      }
    }

    const amountPaid =
      input.payment_method === 'credit'
        ? 0
        : input.payment_method === 'card'
          ? total
          : roundMoney(Math.max(total, Number(input.amount_paid ?? total)));
    const changeAmount = input.payment_method === 'cash' ? roundMoney(Math.max(0, amountPaid - total)) : 0;

    const orderId = this.inTransaction(() => {
      const shiftId = this.ensureOpenShift();
      const invoiceNo = this.generateInvoiceNo();
      const newOrderId = this.run(
        `INSERT INTO orders
          (invoice_no, shift_id, order_type, table_no, customer_id, customer_name,
           subtotal, discount_type, discount_value, discount_amount, total, total_cost, profit,
           payment_method, amount_paid, change_amount, status, void_reason, notes, cashier_id, cashier_name, cashier_phone, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', '', ?, ?, ?, ?, ?)`,
        [
          invoiceNo,
          shiftId,
          input.order_type || 'takeaway',
          input.table_no ?? null,
          input.customer_id ?? null,
          customerName,
          subtotal,
          discountType,
          discountValue,
          discountAmount,
          total,
          totalCost,
          profit,
          input.payment_method,
          amountPaid,
          changeAmount,
          input.notes || '',
          input.cashier_id ?? null,
          input.cashier_name || 'المدير',
          input.cashier_phone || '',
          now,
        ]
      );

      for (const item of normalizedItems) {
        this.db.run(
          `INSERT INTO order_items
            (order_id, product_id, product_name, category_id, category_name, qty, unit_price, unit_cost, line_total, line_cost, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newOrderId,
            item.product_id,
            item.product_name,
            item.category_id || '',
            item.category_name || '',
            item.qty,
            item.unit_price,
            item.unit_cost,
            item.line_total,
            item.line_cost,
            item.notes || '',
          ]
        );
        if (item.track_stock) {
          this.db.run(
            'UPDATE products SET stock_qty = ROUND(stock_qty - ?, 4) WHERE id = ? AND track_stock = 1 AND stock_qty >= ?',
            [item.qty, item.product_id, item.qty]
          );
          const changes = Number(this.get<{ c: number }>('SELECT changes() as c')?.c || 0);
          if (changes === 0) {
            throw new Error(`نفذت كمية "${item.product_name}" من المخزون أثناء إتمام الطلب`);
          }
        }
      }

      if (input.payment_method === 'credit' && input.customer_id) {
        this.db.run('UPDATE customers SET balance = ROUND(balance + ?, 2) WHERE id = ?', [total, input.customer_id]);
      }

      if (input.held_order_id) {
        this.db.run('DELETE FROM held_orders WHERE id = ?', [input.held_order_id]);
      } else if (input.order_type === 'dine_in' && input.table_no) {
        this.db.run("DELETE FROM held_orders WHERE order_type = 'dine_in' AND table_no = ?", [input.table_no]);
      }

      return newOrderId;
    });

    this.persist();
    return this.getOrder(orderId)!;
  }

  getOrder(id: number): Record<string, unknown> | undefined {
    const order = this.get('SELECT * FROM orders WHERE id = ?', [id]);
    if (!order) return undefined;
    const rawItems = this.all<Record<string, unknown>>(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
      [id]
    );
    const returnedByItem = this.all<{ order_item_id: number; qty: number }>(
      `SELECT ri.order_item_id, COALESCE(SUM(ri.qty), 0) as qty
       FROM return_items ri
       JOIN returns r ON r.id = ri.return_id
       WHERE r.order_id = ?
       GROUP BY ri.order_item_id`,
      [id]
    );
    const retMap = new Map(returnedByItem.map((r) => [Number(r.order_item_id), Number(r.qty || 0)]));
    const items = rawItems.map((it) => {
      const returnedQty = retMap.get(Number(it.id)) || 0;
      const origQty = Number(it.qty || 0);
      return {
        ...it,
        returned_qty: returnedQty,
        remaining_qty: Math.max(0, roundMoney(origQty - returnedQty)),
      };
    });
    const returns = this.listReturns({ order_id: id });
    const returnedTotal = roundMoney(returns.reduce((s, r) => s + Number(r.total_refund || 0), 0));
    return { ...order, items, returns, returned_total: returnedTotal };
  }

  listOrders(filter?: {
    from?: string;
    to?: string;
    shift_id?: number;
    cashier_id?: number;
    search?: string;
    payment_method?: string;
    limit?: number;
  }): Array<Record<string, unknown>> {
    const where: string[] = [];
    const params: SqlValue[] = [];

    if (filter?.shift_id) {
      where.push('shift_id = ?');
      params.push(filter.shift_id);
    }
    if (filter?.cashier_id) {
      where.push('cashier_id = ?');
      params.push(filter.cashier_id);
    }
    if (filter?.from) {
      where.push('created_at >= ?');
      params.push(filter.from.length === 10 ? `${filter.from} 00:00:00` : filter.from);
    }
    if (filter?.to) {
      where.push('created_at <= ?');
      params.push(filter.to.length === 10 ? `${filter.to} 23:59:59` : filter.to);
    }
    if (filter?.payment_method && filter.payment_method !== 'all') {
      where.push('payment_method = ?');
      params.push(filter.payment_method);
    }
    if (filter?.search) {
      where.push('(invoice_no LIKE ? OR customer_name LIKE ? OR cashier_name LIKE ? OR notes LIKE ?)');
      const q = `%${filter.search}%`;
      params.push(q, q, q, q);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(500, Number(filter?.limit || 150));
    const orders = this.all(`SELECT * FROM orders ${whereSql} ORDER BY id DESC LIMIT ?`, [...params, limit]);

    return orders.map((o) => {
      const orderId = Number(o.id);
      const rawItems = this.all<Record<string, unknown>>(
        'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
        [orderId]
      );
      const retRows = this.all<{ order_item_id: number; qty: number }>(
        `SELECT ri.order_item_id, COALESCE(SUM(ri.qty), 0) as qty
         FROM return_items ri
         JOIN returns r ON r.id = ri.return_id
         WHERE r.order_id = ?
         GROUP BY ri.order_item_id`,
        [orderId]
      );
      const retMap = new Map(retRows.map((r) => [Number(r.order_item_id), Number(r.qty || 0)]));
      const items = rawItems.map((it) => {
        const returnedQty = retMap.get(Number(it.id)) || 0;
        return {
          ...it,
          returned_qty: returnedQty,
          remaining_qty: Math.max(0, roundMoney(Number(it.qty || 0) - returnedQty)),
        };
      });
      const returnedTotal = roundMoney(
        Number(
          this.get<{ s: number }>('SELECT COALESCE(SUM(total_refund), 0) as s FROM returns WHERE order_id = ?', [
            orderId,
          ])?.s || 0
        )
      );
      return {
        ...o,
        returned_total: returnedTotal,
        items,
      };
    });
  }

  // ==================== RETURNS / REFUNDS ("الاسترجاع") ====================
  private generateReturnNo(): string {
    const seqRow = this.get<{ value: string }>("SELECT value FROM settings WHERE key = 'last_return_seq'");
    const nextSeq = Number(seqRow?.value || 0) + 1;
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('last_return_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [String(nextSeq)]
    );
    const d = todayDateStr().replace(/-/g, '');
    return `RET-${d}-${String(nextSeq).padStart(4, '0')}`;
  }

  getReturn(id: number): Record<string, unknown> | undefined {
    const ret = this.get('SELECT * FROM returns WHERE id = ?', [id]);
    if (!ret) return undefined;
    const items = this.all('SELECT * FROM return_items WHERE return_id = ? ORDER BY id ASC', [id]);
    return { ...ret, items };
  }

  listReturns(filter?: {
    shift_id?: number;
    order_id?: number;
    cashier_id?: number;
    from?: string;
    to?: string;
    limit?: number;
  }): Array<Record<string, unknown>> {
    const where: string[] = [];
    const params: SqlValue[] = [];

    if (filter?.shift_id) {
      where.push('shift_id = ?');
      params.push(filter.shift_id);
    }
    if (filter?.order_id) {
      where.push('order_id = ?');
      params.push(filter.order_id);
    }
    if (filter?.cashier_id) {
      where.push('cashier_id = ?');
      params.push(filter.cashier_id);
    }
    if (filter?.from) {
      where.push('created_at >= ?');
      params.push(filter.from.length === 10 ? `${filter.from} 00:00:00` : filter.from);
    }
    if (filter?.to) {
      where.push('created_at <= ?');
      params.push(filter.to.length === 10 ? `${filter.to} 23:59:59` : filter.to);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(500, Number(filter?.limit || 150));
    const rows = this.all(`SELECT * FROM returns ${whereSql} ORDER BY id DESC LIMIT ?`, [...params, limit]);
    return rows.map((r) => ({
      ...r,
      items: this.all('SELECT * FROM return_items WHERE return_id = ? ORDER BY id ASC', [Number(r.id)]),
    }));
  }

  createReturn(input: CreateReturnInput): Record<string, unknown> {
    const order = this.getOrder(input.order_id);
    if (!order) throw new Error('الفاتورة غير موجودة');
    if (order.status === 'voided') throw new Error('الفاتورة ملغاة مسبقاً ولا يمكن استرجاعها');
    if (order.status === 'returned') throw new Error('تم استرجاع هذه الفاتورة بالكامل مسبقاً');
    if (!input.items || input.items.length === 0) {
      throw new Error('يرجى تحديد صنف واحد على الأقل للاسترجاع');
    }

    const orderItems = (order.items as Array<Record<string, unknown>>) || [];
    const itemById = new Map(orderItems.map((i) => [Number(i.id), i]));

    const orderSubtotal = Number(order.subtotal || 0);
    const orderTotal = Number(order.total || 0);
    const alreadyRefunded = Number(order.returned_total || 0);
    const maxRefundableMoney = roundMoney(Math.max(0, orderTotal - alreadyRefunded));
    const discountRatio = orderSubtotal > 0 ? orderTotal / orderSubtotal : 1;

    const prepared: Array<{
      order_item_id: number;
      product_id: number;
      product_name: string;
      category_id: string;
      category_name: string;
      qty: number;
      unit_price: number;
      unit_cost: number;
      line_refund: number;
      line_cost: number;
    }> = [];

    for (const reqItem of input.items) {
      const qty = roundMoney(Number(reqItem.qty || 0));
      if (qty <= 0) continue;
      const orig = itemById.get(Number(reqItem.order_item_id));
      if (!orig) throw new Error('أحد الأصناف المحددة غير موجود في الفاتورة');
      const remaining = Number(orig.remaining_qty ?? orig.qty);
      if (qty > remaining + 0.001) {
        throw new Error(`الكمية المطلوب استرجاعها من "${orig.product_name}" أكبر من الكمية المتبقية (${remaining})`);
      }
      const unitPrice = roundMoney(Number(orig.unit_price || 0) * discountRatio);
      const unitCost = roundMoney(Number(orig.unit_cost || 0));
      prepared.push({
        order_item_id: Number(orig.id),
        product_id: Number(orig.product_id),
        product_name: String(orig.product_name),
        category_id: String(orig.category_id || ''),
        category_name: String(orig.category_name || ''),
        qty,
        unit_price: unitPrice,
        unit_cost: unitCost,
        line_refund: roundMoney(qty * unitPrice),
        line_cost: roundMoney(qty * unitCost),
      });
    }

    if (prepared.length === 0) {
      throw new Error('يرجى تحديد كمية أكبر من صفر للاسترجاع');
    }

    // Determine whether all remaining items are now being returned
    let allReturned = true;
    const reqQtyMap = new Map(prepared.map((p) => [p.order_item_id, p.qty]));
    for (const orig of orderItems) {
      const rem = Number(orig.remaining_qty ?? orig.qty);
      const nowRet = reqQtyMap.get(Number(orig.id)) || 0;
      if (rem - nowRet > 0.001) {
        allReturned = false;
        break;
      }
    }

    let totalRefund = roundMoney(prepared.reduce((s, p) => s + p.line_refund, 0));
    if (allReturned) {
      // Exact reconciliation on full return to avoid 0.01 rounding drift when discounts existed
      totalRefund = maxRefundableMoney;
    } else if (totalRefund > maxRefundableMoney) {
      totalRefund = maxRefundableMoney;
    }
    const totalCostRefund = roundMoney(prepared.reduce((s, p) => s + p.line_cost, 0));

    const now = nowIsoLocal();
    const reason = String(input.reason || 'استرجاع بناءً على طلب الزبون').trim();

    const returnId = this.inTransaction(() => {
      const shiftId = this.ensureOpenShift();
      const returnNo = this.generateReturnNo();
      const newReturnId = this.run(
        `INSERT INTO returns
          (return_no, order_id, invoice_no, shift_id, payment_method, total_refund, total_cost_refund,
           reason, cashier_id, cashier_name, cashier_phone, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          returnNo,
          input.order_id,
          String(order.invoice_no),
          shiftId,
          String(order.payment_method || 'cash'),
          totalRefund,
          totalCostRefund,
          reason,
          input.cashier_id ?? null,
          input.cashier_name || 'المدير',
          input.cashier_phone || '',
          now,
        ]
      );

      for (const p of prepared) {
        this.db.run(
          `INSERT INTO return_items
            (return_id, order_item_id, product_id, product_name, category_id, category_name,
             qty, unit_price, unit_cost, line_refund, line_cost)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newReturnId,
            p.order_item_id,
            p.product_id,
            p.product_name,
            p.category_id,
            p.category_name,
            p.qty,
            p.unit_price,
            p.unit_cost,
            p.line_refund,
            p.line_cost,
          ]
        );
        // Restore stock for tracked items
        this.db.run('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ? AND track_stock = 1', [
          p.qty,
          p.product_id,
        ]);
      }

      // Reverse customer debt if original order was on credit
      if (order.payment_method === 'credit' && order.customer_id) {
        this.db.run('UPDATE customers SET balance = MAX(0, ROUND(balance - ?, 2)) WHERE id = ?', [
          totalRefund,
          Number(order.customer_id),
        ]);
      }

      const nextStatus = allReturned ? 'returned' : 'partially_returned';
      this.db.run('UPDATE orders SET status = ? WHERE id = ?', [nextStatus, input.order_id]);
      return newReturnId;
    });

    this.persist();
    return this.getReturn(returnId)!;
  }

  // ==================== MOVEMENT SUMMARY ("الحركة") ====================
  getMovementSummary(opts?: { shift_id?: number; cashier_id?: number | null }): Record<string, unknown> {
    const shiftId = opts?.shift_id || this.ensureOpenShift();
    const shift = this.get<Record<string, unknown>>('SELECT id, opened_at FROM shifts WHERE id = ?', [shiftId]);
    const cashierId = opts?.cashier_id ?? null;

    const orderWhere = cashierId
      ? "shift_id = ? AND cashier_id = ? AND status IN ('completed', 'partially_returned', 'returned')"
      : "shift_id = ? AND status IN ('completed', 'partially_returned', 'returned')";
    const orderParams: SqlValue[] = cashierId ? [shiftId, cashierId] : [shiftId];

    const salesAgg = this.get<Record<string, number>>(
      `SELECT
        COUNT(*) as orders_count,
        COALESCE(SUM(total), 0) as gross_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total ELSE 0 END), 0) as card_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total ELSE 0 END), 0) as credit_sales
       FROM orders WHERE ${orderWhere}`,
      orderParams
    )!;

    const retWhere = cashierId ? 'shift_id = ? AND cashier_id = ?' : 'shift_id = ?';
    const retParams: SqlValue[] = cashierId ? [shiftId, cashierId] : [shiftId];
    const retAgg = this.get<Record<string, number>>(
      `SELECT
        COUNT(*) as returns_count,
        COALESCE(SUM(total_refund), 0) as total_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_refund ELSE 0 END), 0) as cash_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total_refund ELSE 0 END), 0) as card_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total_refund ELSE 0 END), 0) as credit_returns
       FROM returns WHERE ${retWhere}`,
      retParams
    )!;

    const soldRaw = this.all<Record<string, unknown>>(
      `SELECT
        oi.product_id,
        oi.product_name,
        COALESCE(NULLIF(oi.category_name, ''), 'أخرى') as category_name,
        SUM(oi.qty) as qty,
        ROUND(SUM(oi.line_total), 2) as revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE ${cashierId ? 'o.shift_id = ? AND o.cashier_id = ?' : 'o.shift_id = ?'}
         AND o.status IN ('completed', 'partially_returned', 'returned')
       GROUP BY oi.product_id, oi.product_name`,
      orderParams
    );

    const retItemsRaw = this.all<Record<string, unknown>>(
      `SELECT
        ri.product_id,
        SUM(ri.qty) as qty,
        ROUND(SUM(ri.line_refund), 2) as refund
       FROM return_items ri
       JOIN returns r ON r.id = ri.return_id
       WHERE ${cashierId ? 'r.shift_id = ? AND r.cashier_id = ?' : 'r.shift_id = ?'}
       GROUP BY ri.product_id`,
      retParams
    );
    const retItemMap = new Map(retItemsRaw.map((r) => [Number(r.product_id), r]));

    const itemsSold = soldRaw
      .map((s) => {
        const ret = retItemMap.get(Number(s.product_id));
        const qty = Number(s.qty || 0);
        const retQty = Number(ret?.qty || 0);
        const netQty = Math.max(0, roundMoney(qty - retQty));
        const netRev = Math.max(0, roundMoney(Number(s.revenue || 0) - Number(ret?.refund || 0)));
        return {
          product_id: Number(s.product_id),
          product_name: String(s.product_name),
          category_name: String(s.category_name),
          qty,
          returned_qty: retQty,
          net_qty: netQty,
          net_revenue: netRev,
        };
      })
      .sort((a, b) => b.net_qty - a.net_qty || b.net_revenue - a.net_revenue);

    let scopeLabel = 'حركة الكافي الكاملة اليوم';
    if (cashierId) {
      const u = this.get<{ name: string }>('SELECT name FROM users WHERE id = ?', [cashierId]);
      scopeLabel = u ? `حركة الموظف: ${u.name}` : 'حركة حسابي اليوم';
    }

    const grossSales = roundMoney(Number(salesAgg.gross_sales || 0));
    const totalReturns = roundMoney(Number(retAgg.total_returns || 0));
    const cashSales = roundMoney(Number(salesAgg.cash_sales || 0));
    const cashReturns = roundMoney(Number(retAgg.cash_returns || 0));
    const cardSales = roundMoney(Number(salesAgg.card_sales || 0));
    const cardReturns = roundMoney(Number(retAgg.card_returns || 0));
    const creditSales = roundMoney(Number(salesAgg.credit_sales || 0));
    const creditReturns = roundMoney(Number(retAgg.credit_returns || 0));

    return {
      shift_id: shiftId,
      shift_opened_at: String(shift?.opened_at || ''),
      scope_label: scopeLabel,
      orders_count: Number(salesAgg.orders_count || 0),
      gross_sales: grossSales,
      returns_count: Number(retAgg.returns_count || 0),
      total_returns: totalReturns,
      net_sales: roundMoney(grossSales - totalReturns),
      cash_sales: cashSales,
      cash_returns: cashReturns,
      net_cash: roundMoney(cashSales - cashReturns),
      card_sales: cardSales,
      card_returns: cardReturns,
      net_card: roundMoney(cardSales - cardReturns),
      credit_sales: creditSales,
      credit_returns: creditReturns,
      net_credit: roundMoney(creditSales - creditReturns),
      items_sold: itemsSold,
      orders: this.listOrders({
        shift_id: shiftId,
        cashier_id: cashierId ?? undefined,
        limit: 200,
      }),
      returns: this.listReturns({
        shift_id: shiftId,
        cashier_id: cashierId ?? undefined,
        limit: 100,
      }),
    };
  }

  voidOrder(id: number, reason: string): Record<string, unknown> {
    const order = this.getOrder(id);
    if (!order) throw new Error('الفاتورة غير موجودة');
    if (order.status === 'voided') throw new Error('الفاتورة ملغاة مسبقاً');
    if (order.status === 'partially_returned' || order.status === 'returned') {
      throw new Error('لا يمكن إلغاء فاتورة مسجل عليها مرتجعات — يرجى إكمال استرجاع باقي الأصناف بدلاً من الإلغاء');
    }

    const shift = this.get<{ closed_at: string | null }>('SELECT closed_at FROM shifts WHERE id = ?', [
      Number(order.shift_id),
    ]);
    if (shift?.closed_at) {
      throw new Error('لا يمكن إلغاء أو تعديل فاتورة من وردية مغلقة مسبقاً');
    }

    this.inTransaction(() => {
      this.db.run("UPDATE orders SET status = 'voided', void_reason = ? WHERE id = ?", [
        String(reason || 'إلغاء فاتورة').trim(),
        id,
      ]);

      // Restore stock for tracked products
      const items = (order.items as Array<Record<string, unknown>>) || [];
      for (const item of items) {
        this.db.run(
          'UPDATE products SET stock_qty = stock_qty + ? WHERE id = ? AND track_stock = 1',
          [Number(item.qty || 0), Number(item.product_id)]
        );
      }

      // Reverse customer debt if credit order
      if (order.payment_method === 'credit' && order.customer_id) {
        this.db.run('UPDATE customers SET balance = MAX(0, ROUND(balance - ?, 2)) WHERE id = ?', [
          Number(order.total || 0),
          Number(order.customer_id),
        ]);
      }
    });

    this.persist();
    return this.getOrder(id)!;
  }

  // ==================== CUSTOMERS & DEBT LEDGER ====================
  listCustomers(): Array<Record<string, unknown>> {
    return this.all('SELECT * FROM customers ORDER BY balance DESC, name ASC').map((c) => ({
      ...c,
      balance: roundMoney(Number(c.balance || 0)),
      credit_limit: roundMoney(Number(c.credit_limit || 0)),
    }));
  }

  saveCustomer(input: CustomerInput): Record<string, unknown> {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('يرجى إدخال اسم الزبون');
    const phone = String(input.phone || '').trim();
    const notes = String(input.notes || '').trim();
    const creditLimit = roundMoney(Math.max(0, Number(input.credit_limit || 0)));

    if (input.id) {
      this.db.run('UPDATE customers SET name = ?, phone = ?, notes = ?, credit_limit = ? WHERE id = ?', [
        name,
        phone,
        notes,
        creditLimit,
        input.id,
      ]);
      this.persist();
      return this.get('SELECT * FROM customers WHERE id = ?', [input.id])!;
    }

    const id = this.run(
      'INSERT INTO customers (name, phone, notes, balance, credit_limit, created_at) VALUES (?, ?, ?, 0, ?, ?)',
      [name, phone, notes, creditLimit, nowIsoLocal()]
    );
    this.persist();
    return this.get('SELECT * FROM customers WHERE id = ?', [id])!;
  }

  deleteCustomer(id: number): void {
    const c = this.get<{ balance: number }>('SELECT balance FROM customers WHERE id = ?', [id]);
    if (c && Number(c.balance) > 0) {
      throw new Error('لا يمكن حذف زبون عليه رصيد دين قائم — قم بتصفية الحساب أولاً');
    }
    this.db.run('DELETE FROM customers WHERE id = ?', [id]);
    this.persist();
  }

  recordDebtPayment(input: DebtPaymentInput): Record<string, unknown> {
    const amount = roundMoney(Number(input.amount));
    if (amount <= 0) throw new Error('يرجى إدخال مبلغ صحيح للتسديد');
    const customer = this.get<{ id: number; name: string; balance: number }>(
      'SELECT id, name, balance FROM customers WHERE id = ?',
      [input.customer_id]
    );
    if (!customer) throw new Error('الزبون غير موجود');
    if (amount > Number(customer.balance) + 0.01) {
      throw new Error(`مبلغ التسديد (${amount} د.ل) أكبر من الدين الحالي (${customer.balance} د.ل)`);
    }

    const id = this.inTransaction(() => {
      const shiftId = this.ensureOpenShift();
      const paymentId = this.run(
        `INSERT INTO debt_payments (customer_id, shift_id, amount, payment_method, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          input.customer_id,
          shiftId,
          amount,
          input.payment_method || 'cash',
          input.notes || '',
          input.created_by || 'المدير',
          nowIsoLocal(),
        ]
      );
      this.db.run('UPDATE customers SET balance = MAX(0, ROUND(balance - ?, 2)) WHERE id = ?', [
        amount,
        input.customer_id,
      ]);
      return paymentId;
    });
    this.persist();
    return this.get('SELECT * FROM debt_payments WHERE id = ?', [id])!;
  }

  getCustomerStatement(customerId: number): Record<string, unknown> {
    const customer = this.get('SELECT * FROM customers WHERE id = ?', [customerId]);
    if (!customer) throw new Error('الزبون غير موجود');
    const orders = this.all(
      "SELECT * FROM orders WHERE customer_id = ? AND status IN ('completed', 'partially_returned', 'returned') ORDER BY id DESC LIMIT 100",
      [customerId]
    );
    const payments = this.all(
      'SELECT * FROM debt_payments WHERE customer_id = ? ORDER BY id DESC LIMIT 100',
      [customerId]
    );
    return { customer, orders, payments };
  }

  // ==================== EXPENSES ====================
  listExpenses(filter?: { shift_id?: number; from?: string; to?: string }): Array<Record<string, unknown>> {
    const where: string[] = [];
    const params: SqlValue[] = [];

    if (filter?.shift_id) {
      where.push('shift_id = ?');
      params.push(filter.shift_id);
    }
    if (filter?.from) {
      where.push('created_at >= ?');
      params.push(filter.from.length === 10 ? `${filter.from} 00:00:00` : filter.from);
    }
    if (filter?.to) {
      where.push('created_at <= ?');
      params.push(filter.to.length === 10 ? `${filter.to} 23:59:59` : filter.to);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return this.all(`SELECT * FROM expenses ${whereSql} ORDER BY id DESC LIMIT 300`, params).map((e) => ({
      ...e,
      amount: roundMoney(Number(e.amount || 0)),
    }));
  }

  createExpense(input: ExpenseInput): Record<string, unknown> {
    const title = String(input.title || '').trim();
    const amount = roundMoney(Number(input.amount));
    if (!title) throw new Error('يرجى إدخال وصف المصروف');
    if (amount <= 0) throw new Error('يرجى إدخال قيمة صحيحة للمصروف');

    const shiftId = this.ensureOpenShift();
    const id = this.run(
      `INSERT INTO expenses (shift_id, category, title, amount, payment_source, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shiftId,
        input.category || 'مشتريات ومواد خام',
        title,
        amount,
        input.payment_source || 'drawer_cash',
        input.notes || '',
        input.created_by || 'المدير',
        nowIsoLocal(),
      ]
    );
    this.persist();
    return this.get('SELECT * FROM expenses WHERE id = ?', [id])!;
  }

  deleteExpense(id: number): void {
    this.db.run('DELETE FROM expenses WHERE id = ?', [id]);
    this.persist();
  }

  // ==================== SHIFTS & DAILY CLOSING ("تقفيلة اليوم") ====================
  private computeShiftSummary(shiftId: number): Record<string, unknown> {
    const shift = this.get<Record<string, unknown>>('SELECT * FROM shifts WHERE id = ?', [shiftId]);
    if (!shift) throw new Error('الوردية غير موجودة');

    // If already closed with saved snapshot, return immutable snapshot merged with shift row
    if (shift.closed_at && shift.snapshot_json) {
      try {
        const snap = JSON.parse(String(shift.snapshot_json));
        return snap;
      } catch {
        // Fallback to recompute
      }
    }

    const salesAgg = this.get<Record<string, number>>(
      `SELECT
        COUNT(*) as orders_count,
        COALESCE(SUM(total), 0) as total_sales,
        COALESCE(SUM(total_cost), 0) as total_cost,
        COALESCE(SUM(discount_amount), 0) as total_discounts,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total ELSE 0 END), 0) as card_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total ELSE 0 END), 0) as credit_sales
      FROM orders
      WHERE shift_id = ? AND status IN ('completed', 'partially_returned', 'returned')`,
      [shiftId]
    )!;

    const retAgg = this.get<Record<string, number>>(
      `SELECT
        COUNT(*) as returns_count,
        COALESCE(SUM(total_refund), 0) as total_returns,
        COALESCE(SUM(total_cost_refund), 0) as total_cost_refund,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_refund ELSE 0 END), 0) as cash_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total_refund ELSE 0 END), 0) as card_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total_refund ELSE 0 END), 0) as credit_returns
      FROM returns
      WHERE shift_id = ?`,
      [shiftId]
    )!;

    const voidedCount = Number(
      this.get<{ c: number }>("SELECT COUNT(*) as c FROM orders WHERE shift_id = ? AND status = 'voided'", [shiftId])
        ?.c || 0
    );

    const expAgg = this.get<Record<string, number>>(
      `SELECT
        COALESCE(SUM(amount), 0) as total_expenses,
        COALESCE(SUM(CASE WHEN payment_source = 'drawer_cash' THEN amount ELSE 0 END), 0) as cash_expenses,
        COALESCE(SUM(CASE WHEN payment_source != 'drawer_cash' THEN amount ELSE 0 END), 0) as external_expenses
      FROM expenses
      WHERE shift_id = ?`,
      [shiftId]
    )!;

    const debtAgg = this.get<Record<string, number>>(
      `SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN amount ELSE 0 END), 0) as debt_payments_cash,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN amount ELSE 0 END), 0) as debt_payments_card
      FROM debt_payments
      WHERE shift_id = ?`,
      [shiftId]
    )!;

    const noCostCount = Number(
      this.get<{ c: number }>(
        `SELECT COUNT(DISTINCT oi.product_id) as c
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.shift_id = ? AND o.status IN ('completed', 'partially_returned') AND oi.unit_cost <= 0`,
        [shiftId]
      )?.c || 0
    );

    const { categories, topProducts } = this.computeCategoryAndProductBreakdowns(
      'o.shift_id = ?',
      [shiftId],
      'r.shift_id = ?',
      [shiftId]
    );

    const cashiersRaw = this.all<Record<string, unknown>>(
      `SELECT
        COALESCE(NULLIF(cashier_name, ''), 'غير محدد') as cashier_name,
        COALESCE(cashier_phone, '') as cashier_phone,
        COUNT(*) as orders_count,
        ROUND(COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total ELSE 0 END), 0), 2) as cash_sales,
        ROUND(COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total ELSE 0 END), 0), 2) as card_sales,
        ROUND(COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total ELSE 0 END), 0), 2) as credit_sales,
        ROUND(COALESCE(SUM(total), 0), 2) as total_sales
       FROM orders
       WHERE shift_id = ? AND status IN ('completed', 'partially_returned', 'returned')
       GROUP BY cashier_name, cashier_phone
       ORDER BY total_sales DESC`,
      [shiftId]
    );

    const cashierReturns = this.all<Record<string, unknown>>(
      `SELECT
        COALESCE(NULLIF(cashier_name, ''), 'غير محدد') as cashier_name,
        COALESCE(cashier_phone, '') as cashier_phone,
        ROUND(COALESCE(SUM(total_refund), 0), 2) as returns_total,
        ROUND(COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_refund ELSE 0 END), 0), 2) as cash_returns
       FROM returns
       WHERE shift_id = ?
       GROUP BY cashier_name, cashier_phone`,
      [shiftId]
    );
    const crMap = new Map(cashierReturns.map((r) => [`${r.cashier_name}|${r.cashier_phone}`, r]));

    const cashiers = cashiersRaw.map((c) => {
      const cr = crMap.get(`${c.cashier_name}|${c.cashier_phone}`);
      const retTotal = roundMoney(Number(cr?.returns_total || 0));
      const cashRet = roundMoney(Number(cr?.cash_returns || 0));
      const cashGross = roundMoney(Number(c.cash_sales || 0));
      const totalGross = roundMoney(Number(c.total_sales || 0));
      return {
        ...c,
        returns_total: retTotal,
        cash_sales: roundMoney(cashGross - cashRet),
        net_cash: roundMoney(cashGross - cashRet),
        total_sales: roundMoney(totalGross - retTotal),
        net_sales: roundMoney(totalGross - retTotal),
      };
    });

    const expenses = this.listExpenses({ shift_id: shiftId });

    const openingCash = roundMoney(Number(shift.opening_cash || 0));
    const totalReturns = roundMoney(Number(retAgg.total_returns || 0));
    const totalCostRefund = roundMoney(Number(retAgg.total_cost_refund || 0));
    const cashReturns = roundMoney(Number(retAgg.cash_returns || 0));
    const cardReturns = roundMoney(Number(retAgg.card_returns || 0));
    const creditReturns = roundMoney(Number(retAgg.credit_returns || 0));

    const totalSales = roundMoney(Number(salesAgg.total_sales || 0) - totalReturns);
    const totalCost = roundMoney(Math.max(0, Number(salesAgg.total_cost || 0) - totalCostRefund));
    const grossProfit = roundMoney(totalSales - totalCost);
    const totalExpenses = roundMoney(Number(expAgg.total_expenses || 0));
    const cashExpenses = roundMoney(Number(expAgg.cash_expenses || 0));
    const externalExpenses = roundMoney(Number(expAgg.external_expenses || 0));
    const totalDiscounts = roundMoney(Number(salesAgg.total_discounts || 0));
    const cashSales = roundMoney(Number(salesAgg.cash_sales || 0) - cashReturns);
    const cardSales = roundMoney(Number(salesAgg.card_sales || 0) - cardReturns);
    const creditSales = roundMoney(Number(salesAgg.credit_sales || 0) - creditReturns);
    const debtPaymentsCash = roundMoney(Number(debtAgg.debt_payments_cash || 0));
    const debtPaymentsCard = roundMoney(Number(debtAgg.debt_payments_card || 0));
    const netProfit = roundMoney(totalSales - totalCost - totalExpenses);
    const profitMargin = totalSales > 0 ? roundMoney((netProfit / totalSales) * 100) : 0;
    const expectedCash = roundMoney(openingCash + cashSales + debtPaymentsCash - cashExpenses);
    const closingCounted =
      shift.closing_cash_counted !== null && shift.closing_cash_counted !== undefined
        ? roundMoney(Number(shift.closing_cash_counted))
        : null;
    const cashDifference = closingCounted !== null ? roundMoney(closingCounted - expectedCash) : 0;

    return {
      id: Number(shift.id),
      opened_at: String(shift.opened_at),
      closed_at: shift.closed_at ? String(shift.closed_at) : null,
      opened_by: String(shift.opened_by || 'المدير'),
      closed_by: String(shift.closed_by || ''),
      opening_cash: openingCash,
      closing_cash_counted: closingCounted,
      expected_cash: expectedCash,
      cash_difference: cashDifference,
      total_sales: totalSales,
      total_cost: totalCost,
      gross_profit: grossProfit,
      total_expenses: totalExpenses,
      cash_expenses: cashExpenses,
      external_expenses: externalExpenses,
      total_discounts: totalDiscounts,
      cash_sales: cashSales,
      card_sales: cardSales,
      credit_sales: creditSales,
      debt_payments_cash: debtPaymentsCash,
      debt_payments_card: debtPaymentsCard,
      net_profit: netProfit,
      profit_margin: profitMargin,
      orders_count: Number(salesAgg.orders_count || 0),
      voided_count: voidedCount,
      returns_count: Number(retAgg.returns_count || 0),
      total_returns: totalReturns,
      cash_returns: cashReturns,
      items_without_cost_count: noCostCount,
      notes: String(shift.notes || ''),
      categories,
      top_products: topProducts,
      cashiers,
      expenses,
    };
  }

  private computeCategoryAndProductBreakdowns(
    orderWhereSql: string,
    orderParams: SqlValue[],
    returnWhereSql: string,
    returnParams: SqlValue[]
  ): { categories: Array<Record<string, unknown>>; topProducts: Array<Record<string, unknown>> } {
    const grossCats = this.all<Record<string, unknown>>(
      `SELECT
        oi.category_id,
        COALESCE(NULLIF(oi.category_name, ''), 'أخرى') as category_name,
        SUM(oi.qty) as qty,
        SUM(oi.line_total) as revenue,
        SUM(oi.line_cost) as cost
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE ${orderWhereSql} AND o.status IN ('completed', 'partially_returned', 'returned')
       GROUP BY oi.category_id, COALESCE(NULLIF(oi.category_name, ''), 'أخرى')`,
      orderParams
    );

    const retCats = this.all<Record<string, unknown>>(
      `SELECT
        ri.category_id,
        COALESCE(NULLIF(ri.category_name, ''), 'أخرى') as category_name,
        SUM(ri.qty) as qty,
        SUM(ri.line_refund) as refund,
        SUM(ri.line_cost) as cost
       FROM return_items ri
       JOIN returns r ON r.id = ri.return_id
       WHERE ${returnWhereSql}
       GROUP BY ri.category_id, COALESCE(NULLIF(ri.category_name, ''), 'أخرى')`,
      returnParams
    );
    const retCatMap = new Map(retCats.map((c) => [`${String(c.category_id || '')}|${String(c.category_name)}`, c]));

    const categories = grossCats
      .map((c) => {
        const ret = retCatMap.get(`${String(c.category_id || '')}|${String(c.category_name)}`);
        const qty = Math.max(0, roundMoney(Number(c.qty || 0) - Number(ret?.qty || 0)));
        const revenue = Math.max(0, roundMoney(Number(c.revenue || 0) - Number(ret?.refund || 0)));
        const cost = Math.max(0, roundMoney(Number(c.cost || 0) - Number(ret?.cost || 0)));
        return {
          category_id: String(c.category_id || ''),
          category_name: String(c.category_name || 'أخرى'),
          qty,
          revenue,
          cost,
          profit: roundMoney(revenue - cost),
        };
      })
      .filter((c) => c.qty > 0 || c.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue);

    const grossProds = this.all<Record<string, unknown>>(
      `SELECT
        oi.product_id,
        oi.product_name,
        COALESCE(NULLIF(oi.category_name, ''), 'أخرى') as category_name,
        SUM(oi.qty) as qty,
        SUM(oi.line_total) as revenue,
        SUM(oi.line_cost) as cost
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE ${orderWhereSql} AND o.status IN ('completed', 'partially_returned', 'returned')
       GROUP BY oi.product_id, oi.product_name`,
      orderParams
    );

    const retProds = this.all<Record<string, unknown>>(
      `SELECT
        ri.product_id,
        SUM(ri.qty) as qty,
        SUM(ri.line_refund) as refund,
        SUM(ri.line_cost) as cost
       FROM return_items ri
       JOIN returns r ON r.id = ri.return_id
       WHERE ${returnWhereSql}
       GROUP BY ri.product_id`,
      returnParams
    );
    const retProdMap = new Map(retProds.map((p) => [Number(p.product_id), p]));

    const topProducts = grossProds
      .map((p) => {
        const ret = retProdMap.get(Number(p.product_id));
        const qty = Math.max(0, roundMoney(Number(p.qty || 0) - Number(ret?.qty || 0)));
        const revenue = Math.max(0, roundMoney(Number(p.revenue || 0) - Number(ret?.refund || 0)));
        const cost = Math.max(0, roundMoney(Number(p.cost || 0) - Number(ret?.cost || 0)));
        return {
          product_id: Number(p.product_id),
          product_name: String(p.product_name),
          category_name: String(p.category_name || 'أخرى'),
          qty,
          revenue,
          cost,
          profit: roundMoney(revenue - cost),
        };
      })
      .filter((p) => p.qty > 0 || p.revenue > 0)
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 15);

    return { categories, topProducts };
  }

  getActiveShiftSummary(): Record<string, unknown> {
    const id = this.ensureOpenShift();
    return this.computeShiftSummary(id);
  }

  getShiftSummaryById(id: number): Record<string, unknown> {
    return this.computeShiftSummary(id);
  }

  updateOpeningCash(amount: number): Record<string, unknown> {
    const id = this.ensureOpenShift();
    const val = roundMoney(Math.max(0, Number(amount || 0)));
    this.db.run('UPDATE shifts SET opening_cash = ? WHERE id = ?', [val, id]);
    this.persist();
    return this.computeShiftSummary(id);
  }

  recalculateActiveShiftCosts(): Record<string, unknown> {
    const shiftId = this.inTransaction(() => {
      const sId = this.ensureOpenShift();
      // Update order_items unit_cost and line_cost from current products.cost_price for active shift
      this.db.run(
        `UPDATE order_items
         SET unit_cost = COALESCE((SELECT cost_price FROM products WHERE products.id = order_items.product_id), unit_cost),
             line_cost = ROUND(qty * COALESCE((SELECT cost_price FROM products WHERE products.id = order_items.product_id), unit_cost), 2)
         WHERE order_id IN (SELECT id FROM orders WHERE shift_id = ? AND status IN ('completed', 'partially_returned'))`,
        [sId]
      );
      // Recompute orders.total_cost & orders.profit
      this.db.run(
        `UPDATE orders
         SET total_cost = COALESCE((SELECT ROUND(SUM(line_cost), 2) FROM order_items WHERE order_items.order_id = orders.id), 0),
             profit = ROUND(total - COALESCE((SELECT ROUND(SUM(line_cost), 2) FROM order_items WHERE order_items.order_id = orders.id), 0), 2)
         WHERE shift_id = ? AND status IN ('completed', 'partially_returned')`,
        [sId]
      );
      return sId;
    });
    this.persist();
    return this.computeShiftSummary(shiftId);
  }

  closeActiveShift(input: CloseShiftInput): { closedShift: Record<string, unknown>; newShift: Record<string, unknown> } {
    const { finalSnapshot, newShiftId } = this.inTransaction(() => {
      const shiftId = this.ensureOpenShift();
      const summary = this.computeShiftSummary(shiftId);
      const closedAt = nowIsoLocal();
      const counted = roundMoney(Math.max(0, Number(input.closing_cash_counted ?? summary.expected_cash)));
      const expected = Number(summary.expected_cash || 0);
      const diff = roundMoney(counted - expected);

      const snapshot = {
        ...summary,
        closed_at: closedAt,
        closed_by: input.closed_by || 'المدير',
        closing_cash_counted: counted,
        cash_difference: diff,
        notes: input.notes || '',
      };

      this.db.run(
        `UPDATE shifts SET
          closed_at = ?, closed_by = ?, closing_cash_counted = ?,
          expected_cash = ?, cash_difference = ?,
          total_sales = ?, total_cost = ?, total_expenses = ?, cash_expenses = ?,
          total_discounts = ?, cash_sales = ?, card_sales = ?, credit_sales = ?,
          debt_payments_cash = ?, debt_payments_card = ?, net_profit = ?,
          orders_count = ?, voided_count = ?, notes = ?, snapshot_json = ?
        WHERE id = ?`,
        [
          closedAt,
          snapshot.closed_by,
          counted,
          expected,
          diff,
          Number(summary.total_sales),
          Number(summary.total_cost),
          Number(summary.total_expenses),
          Number(summary.cash_expenses),
          Number(summary.total_discounts),
          Number(summary.cash_sales),
          Number(summary.card_sales),
          Number(summary.credit_sales),
          Number(summary.debt_payments_cash),
          Number(summary.debt_payments_card),
          Number(summary.net_profit),
          Number(summary.orders_count),
          Number(summary.voided_count),
          snapshot.notes,
          JSON.stringify(snapshot),
          shiftId,
        ]
      );

      // Open fresh shift for the next day/period
      const nextOpening = roundMoney(Math.max(0, Number(input.next_opening_cash || 0)));
      const openedId = this.run('INSERT INTO shifts (opened_at, opened_by, opening_cash) VALUES (?, ?, ?)', [
        nowIsoLocal(),
        input.closed_by || 'المدير',
        nextOpening,
      ]);

      return { finalSnapshot: snapshot, newShiftId: openedId };
    });

    this.persist();
    return {
      closedShift: finalSnapshot,
      newShift: this.computeShiftSummary(newShiftId),
    };
  }

  listClosedShifts(limit = 60): Array<Record<string, unknown>> {
    const rows = this.all<Record<string, unknown>>(
      'SELECT * FROM shifts WHERE closed_at IS NOT NULL ORDER BY id DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => {
      if (r.snapshot_json) {
        try {
          return JSON.parse(String(r.snapshot_json));
        } catch {
          return r;
        }
      }
      return this.computeShiftSummary(Number(r.id));
    });
  }

  // ==================== ANALYTICS & CSV EXPORT ====================
  getAnalytics(fromDate: string, toDate: string): Record<string, unknown> {
    const from = `${fromDate} 00:00:00`;
    const to = `${toDate} 23:59:59`;

    const agg = this.get<Record<string, number>>(
      `SELECT
        COUNT(*) as orders_count,
        COALESCE(SUM(total), 0) as total_sales,
        COALESCE(SUM(total_cost), 0) as total_cost,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total ELSE 0 END), 0) as card_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total ELSE 0 END), 0) as credit_sales
      FROM orders
      WHERE status IN ('completed', 'partially_returned', 'returned') AND created_at >= ? AND created_at <= ?`,
      [from, to]
    )!;

    const retAgg = this.get<Record<string, number>>(
      `SELECT
        COALESCE(SUM(total_refund), 0) as total_returns,
        COALESCE(SUM(total_cost_refund), 0) as total_cost_refund,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_refund ELSE 0 END), 0) as cash_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total_refund ELSE 0 END), 0) as card_returns,
        COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN total_refund ELSE 0 END), 0) as credit_returns
      FROM returns
      WHERE created_at >= ? AND created_at <= ?`,
      [from, to]
    )!;

    const totalExpenses = roundMoney(
      Number(
        this.get<{ s: number }>(
          'SELECT COALESCE(SUM(amount), 0) as s FROM expenses WHERE created_at >= ? AND created_at <= ?',
          [from, to]
        )?.s || 0
      )
    );

    const dailyOrders = this.all<Record<string, unknown>>(
      `SELECT
        substr(created_at, 1, 10) as date,
        COUNT(*) as orders,
        SUM(total) as sales,
        SUM(total_cost) as cost
       FROM orders
       WHERE status IN ('completed', 'partially_returned', 'returned') AND created_at >= ? AND created_at <= ?
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`,
      [from, to]
    );

    const dailyReturns = this.all<Record<string, unknown>>(
      `SELECT
        substr(created_at, 1, 10) as date,
        SUM(total_refund) as refund,
        SUM(total_cost_refund) as cost_refund
       FROM returns
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY substr(created_at, 1, 10)`,
      [from, to]
    );

    const dailyExpenses = this.all<Record<string, unknown>>(
      `SELECT
        substr(created_at, 1, 10) as date,
        ROUND(SUM(amount), 2) as expenses
       FROM expenses
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY substr(created_at, 1, 10)`,
      [from, to]
    );

    const expMap = new Map<string, number>();
    for (const e of dailyExpenses) {
      expMap.set(String(e.date), Number(e.expenses || 0));
    }
    const retDayMap = new Map(dailyReturns.map((r) => [String(r.date), r]));

    const allDates = new Set<string>([
      ...dailyOrders.map((d) => String(d.date)),
      ...dailyReturns.map((r) => String(r.date)),
      ...dailyExpenses.map((e) => String(e.date)),
    ]);
    const orderMap = new Map(dailyOrders.map((d) => [String(d.date), d]));
    const dailySeries = Array.from(allDates)
      .sort()
      .map((date) => {
        const o = orderMap.get(date);
        const r = retDayMap.get(date);
        const sales = roundMoney(Number(o?.sales || 0) - Number(r?.refund || 0));
        const cost = roundMoney(Math.max(0, Number(o?.cost || 0) - Number(r?.cost_refund || 0)));
        const expenses = roundMoney(expMap.get(date) || 0);
        return {
          date,
          orders: Number(o?.orders || 0),
          sales,
          cost,
          expenses,
          profit: roundMoney(sales - cost - expenses),
        };
      });

    const hourlyRaw = this.all<Record<string, unknown>>(
      `SELECT
        CAST(substr(created_at, 12, 2) AS INTEGER) as hour,
        COUNT(*) as orders,
        SUM(total) as sales
       FROM orders
       WHERE status IN ('completed', 'partially_returned', 'returned') AND created_at >= ? AND created_at <= ?
       GROUP BY CAST(substr(created_at, 12, 2) AS INTEGER)
       ORDER BY hour ASC`,
      [from, to]
    );

    const hourlyReturns = this.all<Record<string, unknown>>(
      `SELECT
        CAST(substr(created_at, 12, 2) AS INTEGER) as hour,
        SUM(total_refund) as refund
       FROM returns
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY CAST(substr(created_at, 12, 2) AS INTEGER)`,
      [from, to]
    );
    const retHourMap = new Map(hourlyReturns.map((h) => [Number(h.hour), Number(h.refund || 0)]));
    const hourlyOrderMap = new Map(hourlyRaw.map((h) => [Number(h.hour), h]));
    const allHours = Array.from(new Set([...hourlyOrderMap.keys(), ...retHourMap.keys()])).sort((a, b) => a - b);
    const hourlySeries = allHours.map((hour) => {
      const o = hourlyOrderMap.get(hour);
      const ret = retHourMap.get(hour) || 0;
      return {
        hour,
        orders: Number(o?.orders || 0),
        sales: roundMoney(Number(o?.sales || 0) - ret),
      };
    });

    const { categories, topProducts } = this.computeCategoryAndProductBreakdowns(
      'o.created_at >= ? AND o.created_at <= ?',
      [from, to],
      'r.created_at >= ? AND r.created_at <= ?',
      [from, to]
    );

    const totalSales = roundMoney(Number(agg.total_sales || 0) - Number(retAgg.total_returns || 0));
    const totalCost = roundMoney(Math.max(0, Number(agg.total_cost || 0) - Number(retAgg.total_cost_refund || 0)));
    const grossProfit = roundMoney(totalSales - totalCost);
    const netProfit = roundMoney(totalSales - totalCost - totalExpenses);
    const ordersCount = Number(agg.orders_count || 0);

    return {
      from: fromDate,
      to: toDate,
      total_sales: totalSales,
      total_cost: totalCost,
      gross_profit: grossProfit,
      total_expenses: totalExpenses,
      net_profit: netProfit,
      profit_margin: totalSales > 0 ? roundMoney((netProfit / totalSales) * 100) : 0,
      orders_count: ordersCount,
      avg_order_value: ordersCount > 0 ? roundMoney(totalSales / ordersCount) : 0,
      cash_sales: roundMoney(Number(agg.cash_sales || 0) - Number(retAgg.cash_returns || 0)),
      card_sales: roundMoney(Number(agg.card_sales || 0) - Number(retAgg.card_returns || 0)),
      credit_sales: roundMoney(Number(agg.credit_sales || 0) - Number(retAgg.credit_returns || 0)),
      daily_series: dailySeries,
      hourly_series: hourlySeries,
      categories,
      top_products: topProducts,
    };
  }

  exportOrdersCsv(fromDate: string, toDate: string): string {
    const orders = this.listOrders({ from: fromDate, to: toDate, limit: 5000 });
    const header = [
      'رقم الفاتورة',
      'التاريخ والوقت',
      'النوع',
      'الطاولة',
      'الزبون',
      'الأصناف',
      'المجموع الفرعي',
      'الخصم',
      'الإجمالي',
      'تكلفة الجملة',
      'الربح',
      'طريقة الدفع',
      'الحالة',
      'الكاشير',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const payLabel = (m: string) => (m === 'cash' ? 'كاش' : m === 'card' ? 'بطاقة/مصرفي' : 'على الحساب');
    const lines = [header.map(esc).join(',')];

    for (const o of orders) {
      const itemsStr = ((o.items as Array<Record<string, unknown>>) || [])
        .map((i) => `${i.product_name} × ${i.qty}`)
        .join(' | ');
      lines.push(
        [
          o.invoice_no,
          o.created_at,
          o.order_type === 'dine_in' ? 'طاولة' : 'سفري',
          o.table_no ? `طاولة ${o.table_no}` : '-',
          o.customer_name || '-',
          itemsStr,
          o.subtotal,
          o.discount_amount,
          o.total,
          o.total_cost,
          o.profit,
          payLabel(String(o.payment_method)),
          o.status === 'completed'
            ? 'مكتملة'
            : o.status === 'partially_returned'
              ? 'مرتجع جزئي'
              : o.status === 'returned'
                ? 'مرتجع كامل'
                : 'ملغاة',
          o.cashier_name,
        ]
          .map(esc)
          .join(',')
      );
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  // ==================== BACKUP & RESTORE ====================
  backupToFile(targetPath: string): void {
    this.persist();
    fs.copyFileSync(this.ctx.dbPath, targetPath);
  }

  async restoreFromFile(sourcePath: string): Promise<void> {
    if (!fs.existsSync(sourcePath)) {
      throw new Error('ملف النسخة الاحتياطية غير موجود');
    }
    const buf = fs.readFileSync(sourcePath);

    // Validate SQLite integrity, required tables, schema & migrations on an isolated temp DB BEFORE touching live DB
    const tempDb = new this.SQL.Database(buf);
    const prevDb = this.db;
    let migratedBytes: Buffer;
    try {
      const integrity = tempDb.exec('PRAGMA integrity_check');
      const integrityResult = String(integrity?.[0]?.values?.[0]?.[0] || '').toLowerCase();
      if (integrityResult !== 'ok') {
        throw new Error('ملف النسخة الاحتياطية تالف ولم يجتز فحص السلامة');
      }

      const tablesRes = tempDb.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('products', 'categories', 'orders', 'shifts', 'settings')"
      );
      const foundTables = new Set((tablesRes?.[0]?.values || []).map((row) => String(row[0])));
      for (const reqTable of ['products', 'categories', 'orders', 'shifts', 'settings']) {
        if (!foundTables.has(reqTable)) {
          throw new Error('الملف المحدد ليس نسخة احتياطية صالحة لمنظومة كافي الخط');
        }
      }

      // Run schema creation, migrations, defaults & open shift check inside temp DB before replacing live DB
      this.db = tempDb;
      this.createSchema();
      this.migrateSchema();
      this.seedDefaults();
      this.ensureOpenShift();
      migratedBytes = Buffer.from(tempDb.export());
    } catch (err) {
      this.db = prevDb;
      tempDb.close();
      throw err;
    }

    // Save both a .bak safety copy next to the live DB and a timestamped copy in backupsDir
    if (fs.existsSync(this.ctx.dbPath)) {
      fs.copyFileSync(this.ctx.dbPath, `${this.ctx.dbPath}.bak`);
      const preRestore = path.join(this.ctx.backupsDir, `pre-restore-${Date.now()}.sqlite`);
      fs.copyFileSync(this.ctx.dbPath, preRestore);
    }

    // Atomically write migrated backup to disk, then close previous DB handle
    const tmpPath = `${this.ctx.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, migratedBytes);
    fs.renameSync(tmpPath, this.ctx.dbPath);
    prevDb.close();
  }
}

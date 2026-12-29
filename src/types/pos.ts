export type PaymentMethod = 'cash' | 'card' | 'credit';
export type OrderType = 'takeaway' | 'dine_in';
export type DiscountType = 'fixed' | 'percent';
export type ExpenseSource = 'drawer_cash' | 'external';
export type UserRole = 'admin' | 'cashier';

export interface PrinterDeviceInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
}

export interface PrinterDiagnosticInfo {
  found: boolean;
  name: string;
  portName: string;
  driverName: string;
  status: string;
  jobCount: number;
  usbPorts: string[];
  warning: string;
}

export interface AppSettings {
  cafe_name: string;
  cafe_phone: string;
  cafe_address: string;
  receipt_footer: string;
  currency: string;
  receipt_width: '80mm' | '58mm';
  receipt_printer: string;
  kitchen_printer: string;
  silent_print: boolean;
  auto_print_receipt: boolean;
  auto_print_kitchen: boolean;
  tables_count: number;
  theme: 'light' | 'dark';
  require_pin: boolean;
  github_owner: string;
  github_repo: string;
}

export interface UserPermissions {
  can_sell: boolean;
  can_view_movement: boolean;
  can_refund: boolean;
  can_view_products: boolean;
  can_view_closing: boolean;
  can_view_expenses: boolean;
  can_view_customers: boolean;
  can_view_reports: boolean;
}

export interface UserAccount {
  id: number;
  name: string;
  phone: string;
  role: UserRole;
  active: boolean;
  permissions: UserPermissions;
  created_at: string;
}

export interface PublicUserAccount {
  id: number;
  name: string;
  phone: string;
  role: UserRole;
}

export interface CashierSalesBreakdown {
  cashier_name: string;
  cashier_phone: string;
  orders_count: number;
  cash_sales: number;
  card_sales: number;
  credit_sales: number;
  total_sales: number;
  returns_total?: number;
  net_cash?: number;
  net_sales?: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  active: boolean;
  product_count?: number;
}

export interface Product {
  id: number;
  category_id: string;
  category_name?: string;
  name: string;
  price: number;
  cost_price: number;
  track_stock: boolean;
  stock_qty: number;
  low_stock_threshold: number;
  icon: string;
  barcode: string;
  available: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CartItemInput {
  product_id: number;
  product_name: string;
  category_id: string;
  category_name: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  notes?: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  category_id: string;
  category_name: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  line_total: number;
  line_cost: number;
  notes: string;
}

export interface Order {
  id: number;
  invoice_no: string;
  shift_id: number;
  order_type: OrderType;
  table_no: number | null;
  customer_id: number | null;
  customer_name: string;
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  total: number;
  total_cost: number;
  profit: number;
  payment_method: PaymentMethod;
  amount_paid: number;
  change_amount: number;
  status: 'completed' | 'voided' | 'partially_returned' | 'returned';
  void_reason: string;
  notes: string;
  cashier_id?: number | null;
  cashier_name: string;
  cashier_phone?: string;
  returned_total?: number;
  created_at: string;
  items?: OrderItem[];
  returns?: ReturnRecord[];
}

export interface ReturnItemRecord {
  id: number;
  return_id: number;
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
}

export interface ReturnRecord {
  id: number;
  return_no: string;
  order_id: number;
  invoice_no: string;
  shift_id: number;
  payment_method: PaymentMethod;
  total_refund: number;
  total_cost_refund: number;
  reason: string;
  cashier_id: number | null;
  cashier_name: string;
  cashier_phone: string;
  created_at: string;
  items?: ReturnItemRecord[];
}

export interface MovementSummary {
  shift_id: number;
  shift_opened_at: string;
  scope_label: string;
  orders_count: number;
  gross_sales: number;
  returns_count: number;
  total_returns: number;
  net_sales: number;
  cash_sales: number;
  cash_returns: number;
  net_cash: number;
  card_sales: number;
  card_returns: number;
  net_card: number;
  credit_sales: number;
  credit_returns: number;
  net_credit: number;
  items_sold: Array<{
    product_id: number;
    product_name: string;
    category_name: string;
    qty: number;
    returned_qty: number;
    net_qty: number;
    net_revenue: number;
  }>;
  orders: Order[];
  returns: ReturnRecord[];
}

export interface HeldOrder {
  id: number;
  label: string;
  order_type: OrderType;
  table_no: number | null;
  customer_id: number | null;
  discount_type: DiscountType;
  discount_value: number;
  notes: string;
  items: CartItemInput[];
  updated_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  notes: string;
  balance: number;
  credit_limit: number;
  created_at: string;
}

export interface DebtPayment {
  id: number;
  customer_id: number;
  customer_name?: string;
  shift_id: number;
  amount: number;
  payment_method: 'cash' | 'card';
  notes: string;
  created_by: string;
  created_at: string;
}

export interface Expense {
  id: number;
  shift_id: number;
  category: string;
  title: string;
  amount: number;
  payment_source: ExpenseSource;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface CategorySalesBreakdown {
  category_id: string;
  category_name: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface TopProductBreakdown {
  product_id: number;
  product_name: string;
  category_name: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface ShiftSummary {
  id: number;
  opened_at: string;
  closed_at: string | null;
  opened_by: string;
  closed_by: string;
  opening_cash: number;
  closing_cash_counted: number | null;
  expected_cash: number;
  cash_difference: number;
  total_sales: number;
  total_cost: number;
  gross_profit: number;
  total_expenses: number;
  cash_expenses: number;
  external_expenses: number;
  total_discounts: number;
  cash_sales: number;
  card_sales: number;
  credit_sales: number;
  debt_payments_cash: number;
  debt_payments_card: number;
  net_profit: number;
  profit_margin: number;
  orders_count: number;
  voided_count: number;
  returns_count?: number;
  total_returns?: number;
  cash_returns?: number;
  items_without_cost_count: number;
  notes: string;
  categories: CategorySalesBreakdown[];
  top_products: TopProductBreakdown[];
  cashiers: CashierSalesBreakdown[];
  expenses: Expense[];
}

export interface AnalyticsReport {
  from: string;
  to: string;
  total_sales: number;
  total_cost: number;
  gross_profit: number;
  total_expenses: number;
  net_profit: number;
  profit_margin: number;
  orders_count: number;
  avg_order_value: number;
  cash_sales: number;
  card_sales: number;
  credit_sales: number;
  daily_series: Array<{
    date: string;
    sales: number;
    cost: number;
    expenses: number;
    profit: number;
    orders: number;
  }>;
  hourly_series: Array<{
    hour: number;
    orders: number;
    sales: number;
  }>;
  categories: CategorySalesBreakdown[];
  top_products: TopProductBreakdown[];
}

export interface UpdateStatus {
  state:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  availableVersion?: string;
  releaseNotes?: string;
  progress?: number;
  message?: string;
  repoUrl?: string;
}

export interface AppInfo {
  version: string;
  isPackaged: boolean;
  dbPath: string;
  backupsDir: string;
  githubOwner: string;
  githubRepo: string;
}

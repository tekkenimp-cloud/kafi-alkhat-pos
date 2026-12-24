export type PaymentMethod = 'cash' | 'card' | 'credit';
export type OrderType = 'takeaway' | 'dine_in';
export type DiscountType = 'fixed' | 'percent';
export type ExpenseSource = 'drawer_cash' | 'external';
export type UserRole = 'admin' | 'cashier';

export interface AppSettings {
  cafe_name: string;
  cafe_phone: string;
  cafe_address: string;
  receipt_footer: string;
  currency: string;
  receipt_width: '80mm' | '58mm';
  auto_print_receipt: boolean;
  auto_print_kitchen: boolean;
  tables_count: number;
  theme: 'light' | 'dark';
  require_pin: boolean;
  github_owner: string;
  github_repo: string;
}

export interface UserAccount {
  id: number;
  name: string;
  phone: string;
  role: UserRole;
  pin?: string;
  active: boolean;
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
  status: 'completed' | 'voided';
  void_reason: string;
  notes: string;
  cashier_name: string;
  created_at: string;
  items?: OrderItem[];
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

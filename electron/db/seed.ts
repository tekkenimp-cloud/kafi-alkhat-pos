export interface SeedCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
}

export interface SeedProduct {
  category_id: string;
  name: string;
  price: number;
  cost_price: number;
  icon: string;
  sort_order: number;
}

export const INITIAL_CATEGORIES: SeedCategory[] = [
  { id: 'hot-drinks', name: 'المشروبات الساخنة', icon: '☕', color: '#B45309', sort_order: 1 },
  { id: 'sandwiches', name: 'السندوتشات', icon: '🥪', color: '#C2410C', sort_order: 2 },
  { id: 'fresh-juices', name: 'العصائر الطبيعية', icon: '🥭', color: '#15803D', sort_order: 3 },
  { id: 'cold-drinks', name: 'المشروبات الباردة', icon: '🧊', color: '#0369A1', sort_order: 4 },
  { id: 'addons', name: 'إضافات', icon: '✨', color: '#7E22CE', sort_order: 5 },
  { id: 'sweets', name: 'حلو', icon: '🍰', color: '#BE123C', sort_order: 6 },
  { id: 'ramadan-juices', name: 'عصائر رمضان', icon: '🌙', color: '#A16207', sort_order: 7 },
];

export const INITIAL_PRODUCTS: SeedProduct[] = [
  // المشروبات الساخنة (15 صنف)
  { category_id: 'hot-drinks', name: 'مكياطة', price: 3, cost_price: 0, icon: '☕', sort_order: 1 },
  { category_id: 'hot-drinks', name: 'مكياطة كسارة', price: 3.5, cost_price: 0, icon: '☕', sort_order: 2 },
  { category_id: 'hot-drinks', name: 'مكياطة دبل', price: 6, cost_price: 0, icon: '☕', sort_order: 3 },
  { category_id: 'hot-drinks', name: 'سبسيال', price: 6, cost_price: 0, icon: '⭐', sort_order: 4 },
  { category_id: 'hot-drinks', name: 'قهوة عربية كبيرة', price: 5, cost_price: 0, icon: '🫖', sort_order: 5 },
  { category_id: 'hot-drinks', name: 'قهوة عربية صغيرة', price: 4, cost_price: 0, icon: '🫖', sort_order: 6 },
  { category_id: 'hot-drinks', name: 'سنترا صغيرة', price: 8, cost_price: 0, icon: '☕', sort_order: 7 },
  { category_id: 'hot-drinks', name: 'سنترا كبيرة', price: 12, cost_price: 0, icon: '☕', sort_order: 8 },
  { category_id: 'hot-drinks', name: 'نسكويك', price: 5, cost_price: 0, icon: '🍫', sort_order: 9 },
  { category_id: 'hot-drinks', name: 'نسكافي صغير', price: 5, cost_price: 0, icon: '☕', sort_order: 10 },
  { category_id: 'hot-drinks', name: 'نسكافي كبير', price: 6, cost_price: 0, icon: '☕', sort_order: 11 },
  { category_id: 'hot-drinks', name: 'نسكافي محلاة', price: 7, cost_price: 0, icon: '🍯', sort_order: 12 },
  { category_id: 'hot-drinks', name: 'شاهي تونسي', price: 3, cost_price: 0, icon: '🍵', sort_order: 13 },
  { category_id: 'hot-drinks', name: 'كابتشينو عصرة', price: 7, cost_price: 0, icon: '🥛', sort_order: 14 },
  { category_id: 'hot-drinks', name: 'كابتشينو إيطالي', price: 8, cost_price: 0, icon: '☕', sort_order: 15 },

  // السندوتشات (7 أصناف)
  { category_id: 'sandwiches', name: 'قلايا لحم', price: 9, cost_price: 0, icon: '🥩', sort_order: 1 },
  { category_id: 'sandwiches', name: 'مفروم', price: 7, cost_price: 0, icon: '🥪', sort_order: 2 },
  { category_id: 'sandwiches', name: 'تن بالخلطة', price: 5, cost_price: 0, icon: '🐟', sort_order: 3 },
  { category_id: 'sandwiches', name: 'دحي جبنة', price: 5, cost_price: 0, icon: '🍳', sort_order: 4 },
  { category_id: 'sandwiches', name: 'كبدة وطني', price: 12, cost_price: 0, icon: '🍖', sort_order: 5 },
  { category_id: 'sandwiches', name: 'شاورما قرل عادي', price: 7, cost_price: 0, icon: '🌯', sort_order: 6 },
  { category_id: 'sandwiches', name: 'شاورما قرل تورتيلا', price: 10, cost_price: 0, icon: '🌮', sort_order: 7 },

  // العصائر الطبيعية (4 أصناف)
  { category_id: 'fresh-juices', name: 'مانجا', price: 7, cost_price: 0, icon: '🥭', sort_order: 1 },
  { category_id: 'fresh-juices', name: 'مانجا حليب', price: 8, cost_price: 0, icon: '🥛', sort_order: 2 },
  { category_id: 'fresh-juices', name: 'فراولة', price: 6, cost_price: 0, icon: '🍓', sort_order: 3 },
  { category_id: 'fresh-juices', name: 'فروبي', price: 8, cost_price: 0, icon: '🥤', sort_order: 4 },

  // المشروبات الباردة (9 أصناف)
  { category_id: 'cold-drinks', name: 'سنتوب', price: 1, cost_price: 0, icon: '🧃', sort_order: 1 },
  { category_id: 'cold-drinks', name: 'مشروب غازي كبير', price: 4, cost_price: 0, icon: '🥤', sort_order: 2 },
  { category_id: 'cold-drinks', name: 'مشروب غازي صغير', price: 3, cost_price: 0, icon: '🥫', sort_order: 3 },
  { category_id: 'cold-drinks', name: 'عصير الندى', price: 6, cost_price: 0, icon: '🍊', sort_order: 4 },
  { category_id: 'cold-drinks', name: 'سنتوب بالحليب', price: 3, cost_price: 0, icon: '🥛', sort_order: 5 },
  { category_id: 'cold-drinks', name: 'بوم بوم', price: 6, cost_price: 0, icon: '⚡', sort_order: 6 },
  { category_id: 'cold-drinks', name: 'مكس فلاي', price: 6, cost_price: 0, icon: '⚡', sort_order: 7 },
  { category_id: 'cold-drinks', name: 'ريدبول', price: 14, cost_price: 0, icon: '🔋', sort_order: 8 },
  { category_id: 'cold-drinks', name: 'ماء', price: 1, cost_price: 0, icon: '💧', sort_order: 9 },
];

export const DEFAULT_SETTINGS: Record<string, string> = {
  cafe_name: 'كافي الخط',
  cafe_phone: '',
  cafe_address: '',
  receipt_footer: 'أهلاً بكم في كافي الخط — نتشرف بزيارتكم دائماً',
  currency: 'د.ل',
  receipt_width: '80mm',
  receipt_printer: '',
  kitchen_printer: '',
  silent_print: 'true',
  auto_print_receipt: 'false',
  auto_print_kitchen: 'false',
  tables_count: '12',
  theme: 'light',
  require_pin: 'true',
  github_owner: 'tekkenimp-cloud',
  github_repo: 'kafi-alkhat-pos',
  last_invoice_seq: '0',
  last_return_seq: '0',
  default_worker_permissions: JSON.stringify({
    can_sell: true,
    can_view_movement: true,
    can_refund: true,
    can_view_products: false,
    can_view_closing: false,
    can_view_expenses: false,
    can_view_customers: false,
    can_view_reports: false,
  }),
};

export function fmtMoney(val: number | null | undefined, currency = 'د.ل'): string {
  const n = Number(val || 0);
  const formatted = Number.isInteger(n) ? n.toFixed(2) : n.toFixed(2);
  return `${formatted} ${currency}`;
}

export function fmtPriceShort(val: number | null | undefined, currency = 'د.ل'): string {
  const n = Number(val || 0);
  const str = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
  return `${str} ${currency}`;
}

export function fmtDateTime(str: string | null | undefined): string {
  if (!str) return '-';
  return str.replace('T', ' ').slice(0, 16);
}

export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function paymentLabel(method: string): string {
  if (method === 'cash') return 'كاش (نقدي)';
  if (method === 'card') return 'بطاقة / مصرفي';
  if (method === 'credit') return 'على الحساب (دين)';
  return method;
}

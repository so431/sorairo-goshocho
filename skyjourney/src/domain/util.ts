export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(prefix = 'id'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).slice(2, 18);
  return `${prefix}_${Date.now().toString(36)}${rnd}`;
}

/** ローカル日付 YYYY-MM-DD */
export function todayLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

export function daysBetween(fromYmd: string, toYmd: string): number {
  const a = Date.UTC(+fromYmd.slice(0, 4), +fromYmd.slice(5, 7) - 1, +fromYmd.slice(8, 10));
  const b = Date.UTC(+toYmd.slice(0, 4), +toYmd.slice(5, 7) - 1, +toYmd.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

/** 割り算：分母が0や非数なら null（＝「未算定」） */
export function safeDiv(a: number, b: number): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  const v = a / b;
  return Number.isFinite(v) ? v : null;
}

export const fmtNum = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '未算定' : Math.round(n).toLocaleString('ja-JP');

export const fmtYen = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '未算定' : `${Math.round(n).toLocaleString('ja-JP')}円`;

export const fmtDate = (ymd: string | null | undefined): string => {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-');
  return `${y}/${Number(m)}/${Number(d)}`;
};

const WD = ['日', '月', '火', '水', '木', '金', '土'];
export const fmtDateWd = (ymd: string): string => {
  const d = new Date(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));
  return `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`;
};

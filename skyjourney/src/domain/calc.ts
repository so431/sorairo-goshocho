/**
 * 計算エンジン（純粋関数のみ）
 * 保存された記録から、FOP・回数・費用・判定を毎回計算する。
 * 1つの区間は状態によって「確定」「予約」「計上なし」のどれか1つにしか入らない。
 */
import type {
  AllData, Booking, Dataset, Segment, SegmentStatus, StatusTier, Threshold, YearConfig, BonusFOP, MarriottYear, Inclusion,
} from './types';
import { TIERS, defaultYearConfig, tierName } from './defaults';
import { safeDiv, yearOf, daysBetween } from './util';

/* ---------------- 区間の計上区分 ---------------- */

export type Bucket = 'confirmed' | 'booked' | 'none';

/** 状態 → 計上区分。検討中・欠航・キャンセルは何にも計上しない */
export function bucketOf(status: SegmentStatus): Bucket {
  switch (status) {
    case 'confirmed': return 'confirmed';
    case 'booked':
    case 'flown': return 'booked';
    default: return 'none';
  }
}

/** 区間がFOP・回数に寄与する値（確定側は実際の積算FOP、予約側は予定FOP） */
export function segmentFop(s: Segment): number {
  const b = bucketOf(s.status);
  if (b === 'confirmed') return s.actualFop ?? s.plannedFop;
  if (b === 'booked') return s.plannedFop;
  return 0;
}

/* ---------------- 代金の按分 ---------------- */

/**
 * 予約の代金を区間に按分する。合計は必ず代金と一致する（端数は最大剰余法）。
 * 按分の母数は予約内の全区間（キャンセルされた区間の分が他区間に移らないように）。
 */
export function allocateFare(booking: Booking, segments: Segment[]): Map<string, number> {
  const segs = segments.filter((s) => s.bookingId === booking.id).sort(segOrder);
  const out = new Map<string, number>();
  if (segs.length === 0) return out;
  const fare = Math.max(0, Math.round(booking.fare || 0));

  if (booking.allocation === 'manual') {
    segs.forEach((s) => out.set(s.id, Math.max(0, Math.round(booking.manualAllocation?.[s.id] ?? 0))));
    return out;
  }
  let weights = segs.map((s) => (booking.allocation === 'fop' ? Math.max(0, s.plannedFop || 0) : 1));
  if (weights.every((w) => w === 0)) weights = segs.map(() => 1);
  const wsum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (fare * w) / wsum);
  const floors = raw.map(Math.floor);
  let rest = fare - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const o of order) { if (rest <= 0) break; floors[o.i] += 1; rest -= 1; }
  segs.forEach((s, i) => out.set(s.id, floors[i]));
  return out;
}

export function segOrder(a: Segment, b: Segment): number {
  return a.flightDate.localeCompare(b.flightDate) || (a.departureTime ?? '').localeCompare(b.departureTime ?? '') || a.createdAt.localeCompare(b.createdAt);
}

/** 区間の費用（その区間の搭乗日の年度に計上） */
export function segmentCost(s: Segment, share: number): number {
  switch (s.status) {
    case 'booked':
    case 'flown':
    case 'confirmed': return share;
    case 'cancelled': return Math.max(0, s.cancelFee || 0);
    case 'irregular': return Math.max(0, share - (s.refundAmount || 0));
    default: return 0; // 検討中
  }
}

export function bookingPaid(b: Booking): number {
  return (b.payments ?? []).reduce((a, p) => a + (Number(p.amount) || 0), 0);
}

/* ---------------- 合計 ---------------- */

export interface Totals {
  totalFop: number;
  jalFop: number;
  count: number;
  jalCount: number;
  countRouteMinFop: number;
  /** ダイヤモンドメタル用：JALグループ便の搭乗FOP（＋設定で算入するボーナス） */
  dmFop: number;
}

export interface FlightBreakdown {
  confirmedFop: number; bookedFop: number;
  confirmedJalFop: number; bookedJalFop: number;
  confirmedCount: number; bookedCount: number;
  confirmedJalCount: number; bookedJalCount: number;
}

export interface BonusBreakdown {
  marriottConfirmed: number; marriottPlanned: number;
  bonusConfirmed: number; bonusPlanned: number; bonusUnannounced: number;
}

export interface CostSummary {
  fareCost: number; // 航空券（按分後・状態反映済み）
  activeFare: number; // 予約済み・搭乗済み・確定の区間分
  feeCost: number; // 取消手数料＋欠航の未払戻分
  refundTotal: number;
  extraCost: number;
  total: number; // 航空券＋その他費用
  paid: number;
  unpaid: number;
}

export interface YearSummary {
  year: number;
  dataset: Dataset;
  config: YearConfig;
  segments: Segment[]; // その年度に搭乗日がある区間
  flight: FlightBreakdown;
  bonus: BonusBreakdown;
  stages: { confirmed: Totals; booked: Totals; withUnannounced: Totals };
  costs: CostSummary;
  needsConfirmation: Segment[]; // 搭乗日を過ぎた予約済み
  nextFlight: Segment | null;
  daysLeft: number; // 年末までの残り日数（過去年度は0、未来年度は365/366）
}

const emptyTotals = (): Totals => ({ totalFop: 0, jalFop: 0, count: 0, jalCount: 0, countRouteMinFop: 0, dmFop: 0 });

function addBonus(t: Totals, fop: number, inc: Inclusion, cfg: YearConfig) {
  if (inc.totalFop) t.totalFop += fop;
  if (inc.jalFop) t.jalFop += fop;
  if (inc.countRouteMinFop) t.countRouteMinFop += fop;
  if (cfg.diamondMetalIncludesBonus && inc.diamondMetal) t.dmFop += fop;
  // 搭乗回数には常に算入しない
}

export function configFor(data: AllData, year: number, dataset: Dataset): YearConfig {
  return data.yearConfigs.find((c) => c.year === year && c.dataset === dataset) ?? defaultYearConfig(year, dataset);
}

export function summarizeYear(data: AllData, year: number, dataset: Dataset, today: string): YearSummary {
  const cfg = configFor(data, year, dataset);
  const allSegs = data.segments.filter((s) => s.dataset === dataset);
  const segs = allSegs.filter((s) => yearOf(s.flightDate) === year).sort(segOrder);

  const flight: FlightBreakdown = {
    confirmedFop: 0, bookedFop: 0, confirmedJalFop: 0, bookedJalFop: 0,
    confirmedCount: 0, bookedCount: 0, confirmedJalCount: 0, bookedJalCount: 0,
  };
  for (const s of segs) {
    const b = bucketOf(s.status);
    if (b === 'none') continue;
    const fop = segmentFop(s);
    const cnt = s.countEligible ? 1 : 0;
    if (b === 'confirmed') {
      flight.confirmedFop += fop; flight.confirmedCount += cnt;
      if (s.jalGroup) { flight.confirmedJalFop += fop; flight.confirmedJalCount += cnt; }
    } else {
      flight.bookedFop += fop; flight.bookedCount += cnt;
      if (s.jalGroup) { flight.bookedJalFop += fop; flight.bookedJalCount += cnt; }
    }
  }

  // ---- ステージ別合計 ----
  const minBase = (fop: number, jal: number) => (cfg.countRouteMinFopBasis === 'jal' ? jal : fop);
  const confirmed = emptyTotals();
  confirmed.totalFop = flight.confirmedFop;
  confirmed.jalFop = flight.confirmedJalFop;
  confirmed.count = flight.confirmedCount;
  confirmed.jalCount = flight.confirmedJalCount;
  confirmed.countRouteMinFop = minBase(flight.confirmedFop, flight.confirmedJalFop);
  confirmed.dmFop = flight.confirmedJalFop;

  const booked = emptyTotals();
  booked.totalFop = flight.confirmedFop + flight.bookedFop;
  booked.jalFop = flight.confirmedJalFop + flight.bookedJalFop;
  booked.count = flight.confirmedCount + flight.bookedCount;
  booked.jalCount = flight.confirmedJalCount + flight.bookedJalCount;
  booked.countRouteMinFop = minBase(booked.totalFop, booked.jalFop);
  booked.dmFop = booked.jalFop;

  const bonus: BonusBreakdown = { marriottConfirmed: 0, marriottPlanned: 0, bonusConfirmed: 0, bonusPlanned: 0, bonusUnannounced: 0 };
  const mar: MarriottYear | undefined = data.marriott.find((m) => m.year === year && m.dataset === dataset);
  if (mar) {
    if (mar.confirmedFop != null) {
      bonus.marriottConfirmed = mar.confirmedFop;
      addBonus(confirmed, mar.confirmedFop, mar.inclusion, cfg);
      addBonus(booked, mar.confirmedFop, mar.inclusion, cfg);
    } else {
      bonus.marriottPlanned = mar.plannedFop;
      addBonus(booked, mar.plannedFop, mar.inclusion, cfg);
    }
  }
  const bonuses: BonusFOP[] = data.bonuses.filter((b) => b.year === year && b.dataset === dataset);
  const withUnannounced = emptyTotals();
  for (const b of bonuses) {
    if (b.status === 'confirmed') { bonus.bonusConfirmed += b.fop; addBonus(confirmed, b.fop, b.inclusion, cfg); addBonus(booked, b.fop, b.inclusion, cfg); }
    else if (b.status === 'planned') { bonus.bonusPlanned += b.fop; addBonus(booked, b.fop, b.inclusion, cfg); }
  }
  Object.assign(withUnannounced, booked);
  for (const b of bonuses) {
    if (b.status === 'unannounced') { bonus.bonusUnannounced += b.fop; addBonus(withUnannounced, b.fop, b.inclusion, cfg); }
  }

  // ---- 費用 ----
  const costs: CostSummary = { fareCost: 0, activeFare: 0, feeCost: 0, refundTotal: 0, extraCost: 0, total: 0, paid: 0, unpaid: 0 };
  const bookings = data.bookings.filter((b) => b.dataset === dataset);
  for (const bk of bookings) {
    const shares = allocateFare(bk, allSegs);
    const ratio = bk.fare > 0 ? Math.min(1, bookingPaid(bk) / bk.fare) : 1;
    for (const s of allSegs) {
      if (s.bookingId !== bk.id || yearOf(s.flightDate) !== year) continue;
      const share = shares.get(s.id) ?? 0;
      const c = segmentCost(s, share);
      costs.fareCost += c;
      if (bucketOf(s.status) !== 'none') {
        costs.activeFare += c;
        costs.paid += c * ratio;
        costs.unpaid += c * (1 - ratio);
      } else if (s.status === 'cancelled' || s.status === 'irregular') {
        costs.feeCost += c;
        costs.paid += c;
        if (s.status === 'irregular') costs.refundTotal += s.refundAmount || 0;
      }
    }
  }
  costs.extraCost = data.extraCosts.filter((e) => e.dataset === dataset && yearOf(e.date) === year).reduce((a, e) => a + e.amount, 0);
  costs.total = costs.fareCost + costs.extraCost;
  costs.paid = Math.round(costs.paid);
  costs.unpaid = Math.round(costs.unpaid);

  const needsConfirmation = segs.filter((s) => s.status === 'booked' && s.flightDate < today);
  const nextFlight = allSegs.filter((s) => s.status === 'booked' && s.flightDate >= today).sort(segOrder)[0] ?? null;

  const ty = yearOf(today);
  const daysLeft = year < ty ? 0 : year > ty ? daysBetween(`${year}-01-01`, `${year}-12-31`) + 1 : daysBetween(today, `${year}-12-31`);

  return { year, dataset, config: cfg, segments: segs, flight, bonus, stages: { confirmed, booked, withUnannounced }, costs, needsConfirmation, nextFlight, daysLeft };
}

/* ---------------- ステイタス判定 ---------------- */

export interface RouteResult {
  achieved: boolean;
  shortfalls: string[];
  /** 不足量（数値） */
  lack: { fop: number; jalFop: number; count: number; jalCount: number; minFop: number };
}
export interface Judgement {
  tier: StatusTier;
  achieved: boolean;
  fopRoute: RouteResult;
  countRoute: RouteResult;
}

const lackOf = (need: number | null, have: number) => (need == null ? 0 : Math.max(0, need - have));

export function judgeTier(tier: StatusTier, t: Totals, th: Threshold): Judgement {
  const isDM = tier === 'diamondMetal';
  // FOPルート
  const f = { fop: isDM ? 0 : lackOf(th.totalFop, t.totalFop), jalFop: lackOf(th.jalFop, isDM ? t.dmFop : t.jalFop), count: 0, jalCount: 0, minFop: 0 };
  const fs: string[] = [];
  if (f.fop > 0) fs.push(`総FOPが${f.fop.toLocaleString('ja-JP')}不足`);
  if (f.jalFop > 0) fs.push(`${isDM ? 'JALグループ便の搭乗FOP' : 'JALグループ便FOP'}が${f.jalFop.toLocaleString('ja-JP')}不足`);
  // 回数ルート
  const cnt = isDM ? t.jalCount : t.count; // ダイヤモンドメタルは全てJALグループ便
  const c = {
    fop: 0, jalFop: 0,
    count: lackOf(th.count, cnt),
    jalCount: lackOf(th.jalCount, t.jalCount),
    minFop: lackOf(th.countRouteMinFop, isDM ? t.dmFop : t.countRouteMinFop),
  };
  const cs: string[] = [];
  if (c.count > 0) cs.push(`${isDM ? 'JALグループ便の搭乗回数' : '搭乗回数'}が${c.count}回不足`);
  if (!isDM && c.jalCount > 0) cs.push(`JALグループ便回数が${c.jalCount}回不足`);
  if (c.minFop > 0) cs.push(`${isDM ? 'JALグループ便FOP' : '最低FOP'}が${c.minFop.toLocaleString('ja-JP')}不足`);
  const fopRoute = { achieved: fs.length === 0, shortfalls: fs, lack: f };
  const countRoute = { achieved: cs.length === 0, shortfalls: cs, lack: c };
  return { tier, achieved: fopRoute.achieved || countRoute.achieved, fopRoute, countRoute };
}

export function routeText(r: RouteResult): string {
  return r.achieved ? '達成' : `未達（${r.shortfalls.join('、')}）`;
}

export function highestTier(t: Totals, cfg: YearConfig): StatusTier | null {
  let best: StatusTier | null = null;
  for (const tier of TIERS) if (judgeTier(tier, t, cfg.thresholds[tier]).achieved) best = tier;
  return best;
}

/* ---------------- 有効なステイタス ---------------- */

export interface ValidStatus {
  tier: StatusTier | 'none';
  name: string;
  validUntil: string | null;
  source: 'computed' | 'manual' | 'none';
  achievedYear?: number;
}

const tierRank = (t: StatusTier | 'none') => (t === 'none' ? -1 : TIERS.indexOf(t));

/** 達成年の翌々年3月末まで有効。確定実績のみで判定し、手入力のステイタスと比べて高い方 */
export function currentValidStatus(data: AllData, dataset: Dataset, today: string, manual: { tier: StatusTier | 'none'; validUntil: string | null }): ValidStatus {
  const years = new Set<number>(data.segments.filter((s) => s.dataset === dataset).map((s) => yearOf(s.flightDate)));
  data.bonuses.filter((b) => b.dataset === dataset).forEach((b) => years.add(b.year));
  data.marriott.filter((m) => m.dataset === dataset).forEach((m) => years.add(m.year));
  let best: ValidStatus = { tier: 'none', name: 'なし', validUntil: null, source: 'none' };
  for (const y of years) {
    const until = `${y + 2}-03-31`;
    if (today > until || y > yearOf(today)) continue;
    const sum = summarizeYear(data, y, dataset, today);
    const t = highestTier(sum.stages.confirmed, sum.config);
    if (t && tierRank(t) > tierRank(best.tier)) best = { tier: t, name: tierName(t, y + 1), validUntil: until, source: 'computed', achievedYear: y };
  }
  if (manual.tier !== 'none' && (!manual.validUntil || manual.validUntil >= today) && tierRank(manual.tier) > tierRank(best.tier)) {
    best = { tier: manual.tier, name: tierName(manual.tier, yearOf(today)), validUntil: manual.validUntil, source: 'manual' };
  }
  return best;
}

/* ---------------- 効率 ---------------- */

export interface Efficiency {
  fopUnit: number | null; // 搭乗由来FOP単価（予約込み）
  boardingUnit: number | null; // 平均搭乗単価
  remainingFop: number; // 目標まで（予約込み・FOPルート）
  remainingCount: number; // 目標まで（予約込み・回数ルート）
  remainingBudget: number | null;
  targetFopUnit: number | null; // これから買う航空券の上限目標FOP単価
  targetBoardingUnit: number | null;
}

export function efficiency(sum: YearSummary, includeExtra = false): Efficiency {
  const cost = includeExtra ? sum.costs.activeFare + sum.costs.extraCost : sum.costs.activeFare;
  const fop = sum.flight.confirmedFop + sum.flight.bookedFop;
  const cnt = sum.flight.confirmedCount + sum.flight.bookedCount;
  let remainingFop = 0, remainingCount = 0;
  if (sum.config.goal !== 'none') {
    const j = judgeTier(sum.config.goal, sum.stages.booked, sum.config.thresholds[sum.config.goal]);
    remainingFop = Math.max(j.fopRoute.lack.fop, j.fopRoute.lack.jalFop);
    remainingCount = Math.max(j.countRoute.lack.count, j.countRoute.lack.jalCount);
  }
  const spent = sum.costs.total;
  const remainingBudget = sum.config.budget == null ? null : sum.config.budget - spent;
  return {
    fopUnit: safeDiv(cost, fop),
    boardingUnit: safeDiv(cost, cnt),
    remainingFop, remainingCount, remainingBudget,
    targetFopUnit: remainingBudget == null ? null : safeDiv(remainingBudget, remainingFop),
    targetBoardingUnit: remainingBudget == null ? null : safeDiv(remainingBudget, remainingCount),
  };
}

/** 全データの件数と合計（バックアップ照合用） */
export function fingerprint(data: AllData, dataset: Dataset, today: string) {
  const years = new Set<number>(data.segments.filter((s) => s.dataset === dataset).map((s) => yearOf(s.flightDate)));
  let fop = 0, cost = 0;
  for (const y of years) {
    const s = summarizeYear(data, y, dataset, today);
    fop += s.stages.withUnannounced.totalFop;
    cost += s.costs.total;
  }
  return {
    counts: {
      bookings: data.bookings.length, segments: data.segments.length, bonuses: data.bonuses.length,
      marriott: data.marriott.length, yearConfigs: data.yearConfigs.length, extraCosts: data.extraCosts.length, lsp: data.lsp.length,
    },
    fop, cost,
  };
}

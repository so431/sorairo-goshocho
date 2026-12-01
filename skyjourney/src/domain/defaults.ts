import type {
  AppSettings, Dataset, Inclusion, MarriottTier, SegmentStatus, StatusTier, Threshold, YearConfig, Goal, Purpose, CabinClass,
} from './types';
import { SCHEMA_VERSION } from './types';
import { newId, nowIso } from './util';

export const RULES_CHECKED_AT = '2026-12-01';
export const REFERENCE_URLS = [
  { label: 'FLY ON ステイタス獲得条件', url: 'https://www.jal.co.jp/jp/ja/jalmile/flyon/status_conditions.html' },
  { label: 'ダイヤモンドメタル特典', url: 'https://www.jal.co.jp/jp/ja/jalmile/flyon/diamond-metal/' },
  { label: 'Marriott Bonvoy 会員資格とFOP', url: 'https://www.jal.co.jp/jp/ja/jmb/marriott-status/' },
];

export const TIERS: StatusTier[] = ['crystal', 'sapphire', 'premier', 'diamond', 'diamondMetal'];

/** 2027年1月1日搭乗分から「JGCプレミア」→「JMBプレミア」 */
export function tierName(tier: StatusTier | 'none', year: number): string {
  switch (tier) {
    case 'crystal': return 'JMBクリスタル';
    case 'sapphire': return 'JMBサファイア';
    case 'premier': return year >= 2027 ? 'JMBプレミア' : 'JGCプレミア';
    case 'diamond': return 'JMBダイヤモンド';
    case 'diamondMetal': return 'ダイヤモンドメタル特典';
    default: return 'なし';
  }
}
export function goalName(goal: Goal, year: number): string {
  return goal === 'none' ? '目標なし（休みの年）' : tierName(goal, year);
}

/** 2027年の初期値（ユーザー指定・2026-12-01確認） */
export function defaultThresholds(): Record<StatusTier, Threshold> {
  return {
    crystal: { totalFop: 30000, jalFop: 15000, count: 30, jalCount: 15, countRouteMinFop: 10000 },
    sapphire: { totalFop: 50000, jalFop: 25000, count: 50, jalCount: 25, countRouteMinFop: 15000 },
    premier: { totalFop: 80000, jalFop: 40000, count: 80, jalCount: 40, countRouteMinFop: 25000 },
    diamond: { totalFop: 100000, jalFop: 50000, count: 120, jalCount: 60, countRouteMinFop: 35000 },
    diamondMetal: { totalFop: null, jalFop: 150000, count: 180, jalCount: 180, countRouteMinFop: 50000 },
  };
}

export const MARRIOTT_DEFAULT: Record<MarriottTier, number> = {
  member: 2000, silver: 5000, gold: 10000, platinum: 20000, titanium: 30000, ambassador: 40000,
};

/** Marriott分の算入先の初期値（未確認のものは保守的にOFF） */
export const MARRIOTT_DEFAULT_INCLUSION: Inclusion = {
  totalFop: true, jalFop: false, countRouteMinFop: false, diamondMetal: false,
};

export function defaultFlags(): YearConfig['flags'] {
  return {
    thresholds: { unverified: false, note: 'ユーザー指定値（2026-12-01確認）。毎年、公式サイトで確認してください。' },
    countRouteMinFopBasis: { unverified: true, note: '回数ルートの最低FOPが「総FOP」か「JALグループ便FOP」か未確認。初期値は総FOP。' },
    marriottJalFop: { unverified: true, note: 'Marriott分がJALグループ便FOPに算入されるか未確認（初期値：算入しない）' },
    marriottCountRouteMinFop: { unverified: true, note: 'Marriott分が回数ルートの最低FOPに算入されるか未確認（初期値：算入しない）' },
    fopRules: { unverified: true, note: '換算率・搭乗ボーナスは年度ごとに公式で確認してください（Phase2で自動計算に使用）' },
    marriottTable: { unverified: true, note: 'Marriott資格別の付与FOPは年度ごとに確認してください' },
  };
}

export function defaultYearConfig(year: number, dataset: Dataset = 'real'): YearConfig {
  const t = nowIso();
  return {
    id: `${dataset}-${year}`,
    createdAt: t, updatedAt: t, schemaVersion: SCHEMA_VERSION, dataset,
    year,
    goal: 'diamond',
    thresholds: defaultThresholds(),
    countRouteMinFopBasis: 'total',
    diamondMetalIncludesBonus: false,
    budget: null,
    fopRules: {
      domesticMultiplier: 2, asiaOceaniaMultiplier: 1.5, otherIntlMultiplier: 1,
      boardingBonusFlex: 400, boardingBonusSaver: 200,
    },
    marriottTable: { ...MARRIOTT_DEFAULT },
    flags: defaultFlags(),
  };
}

export function defaultSettings(): AppSettings {
  return {
    homeAirport: 'FUK',
    selectedYear: 2027,
    selectedDataset: 'real',
    manualStatus: { tier: 'none', validUntil: null },
    lastBackupAt: null,
    onboardedAt: null,
    recentRoutes: [],
  };
}

export const INITIAL_YEAR = 2027;

export const STATUS_LABEL: Record<SegmentStatus, string> = {
  considering: '検討中',
  booked: '予約済み',
  flown: '搭乗済み・積算待ち',
  confirmed: '積算確定',
  irregular: '欠航',
  cancelled: 'キャンセル',
};

export const PURPOSE_LABEL: Record<Purpose, string> = {
  shugyo: '修行', travel: '旅行', work: '仕事', family: '帰省', other: 'その他',
};

export const CABIN_LABEL: Record<CabinClass, string> = {
  economy: '普通席', classJ: 'クラスJ', first: 'ファーストクラス', premiumEconomy: 'プレミアムエコノミー', business: 'ビジネス',
};

/** JALグループ運航会社（初期値。区間ごとにフラグで上書き可能） */
export const JAL_GROUP_CARRIERS = ['JL', 'JC', 'NU', 'HAC', 'RAC', 'JTA', 'J-AIR', 'JAC', 'XJ', 'GK', 'ZG'];

export function newIdFor(prefix: string) { return newId(prefix); }

/**
 * データモデル
 * 原則：合計値は保存しない。保存するのは「記録（イベント）」だけ。
 * FOP・回数・費用は、表示のたびに記録から計算する（domain/calc.ts）。
 */

export const SCHEMA_VERSION = 1;

/** 実データとデモデータを完全に分けるためのデータセット区分 */
export type Dataset = 'real' | 'demo';

export interface BaseEntity {
  id: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  schemaVersion: number;
  dataset: Dataset;
}

export type Purpose = 'shugyo' | 'travel' | 'work' | 'family' | 'other';
export type Allocation = 'equal' | 'fop' | 'manual';

export interface Payment {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // 円
  memo?: string;
}

/** 予約（PNR単位）。航空券代金は往復でもここに1回だけ持つ */
export interface Booking extends BaseEntity {
  reservedAt: string; // 予約日 YYYY-MM-DD
  pnr?: string;
  fare: number; // 航空券代金（円）
  payments: Payment[];
  allocation: Allocation;
  /** 手動按分のときの区間別金額（segmentId → 円） */
  manualAllocation: Record<string, number>;
  purpose: Purpose;
  memo?: string;
}

/**
 * 区間の状態
 * considering 検討中 / booked 予約済み / flown 搭乗済み・積算待ち /
 * confirmed 積算確定 / irregular 欠航 / cancelled キャンセル
 */
export type SegmentStatus = 'considering' | 'booked' | 'flown' | 'confirmed' | 'irregular' | 'cancelled';

export type CabinClass = 'economy' | 'classJ' | 'first' | 'premiumEconomy' | 'business';

export interface Segment extends BaseEntity {
  bookingId: string;
  flightDate: string; // 搭乗日 YYYY-MM-DD（年度判定はこの日付）
  flightNo: string;
  marketingCarrier: string; // 販売航空会社（例 JL）
  operatingCarrier: string; // 運航会社（例 JL, JC, NU, 3X, HAC, RAC）
  origin: string; // IATA
  destination: string; // IATA
  departureTime?: string; // HH:mm
  arrivalTime?: string; // HH:mm
  cabin: CabinClass;
  fareType: string; // 運賃種別（自由入力。例 セイバー）
  segmentMiles: number | null; // 区間マイル
  plannedFop: number;
  plannedMiles: number;
  actualFop: number | null; // 実際の積算FOP（確定時に入力）
  actualMiles: number | null;
  confirmedAt?: string; // 確定日
  jalGroup: boolean; // JALグループ便FOP/回数の対象
  countEligible: boolean; // 搭乗回数の対象
  status: SegmentStatus;
  /** 欠航時の払戻額（円） */
  refundAmount: number;
  /** キャンセル時の取消手数料（円） */
  cancelFee: number;
  memo?: string;
}

/** ボーナスFOPの算入先 */
export interface Inclusion {
  totalFop: boolean;
  jalFop: boolean;
  countRouteMinFop: boolean;
  diamondMetal: boolean;
}

/** planned 予定（発表済み） / confirmed 確定 / unannounced 未発表・未確認（見込み第3段階のみ） */
export type BonusStatus = 'planned' | 'confirmed' | 'unannounced';

export interface BonusFOP extends BaseEntity {
  year: number;
  name: string;
  fop: number;
  status: BonusStatus;
  grantedAt?: string;
  inclusion: Inclusion;
  memo?: string;
}

export type MarriottTier = 'member' | 'silver' | 'gold' | 'platinum' | 'titanium' | 'ambassador';

/** Marriott Bonvoy：1年度につき1レコードまで（Phase2で画面実装） */
export interface MarriottYear extends BaseEntity {
  year: number;
  linked: boolean;
  linkedAt?: string;
  tierAtJudgement: MarriottTier; // 判定時の会員資格（付与FOPはこれで決まる）
  currentTier?: MarriottTier;
  nextYearTier?: MarriottTier;
  plannedFop: number;
  confirmedFop: number | null;
  expectedGrantPeriod?: string;
  grantedAt?: string;
  inclusion: Inclusion;
  memo?: string;
}

export type StatusTier = 'crystal' | 'sapphire' | 'premier' | 'diamond' | 'diamondMetal';
export type Goal = StatusTier | 'none';

export interface Threshold {
  /** 総FOP（null = 基準なし） */
  totalFop: number | null;
  /** JALグループ便FOP（ダイヤモンドメタルは「JALグループ便の搭乗FOP」） */
  jalFop: number;
  count: number;
  jalCount: number;
  /** 回数ルートの最低FOP */
  countRouteMinFop: number;
}

/** 編集可能な設定値の「未確認」フラグ */
export interface ConfigFlag {
  unverified: boolean;
  note: string;
}

export interface YearConfig extends BaseEntity {
  year: number;
  goal: Goal;
  thresholds: Record<StatusTier, Threshold>;
  /** 回数ルートの最低FOPを何で判定するか */
  countRouteMinFopBasis: 'total' | 'jal';
  /** ダイヤモンドメタル判定にMarriott/ボーナスFOPを含めるか（初期値：含めない） */
  diamondMetalIncludesBonus: boolean;
  budget: number | null;
  /** FOP換算率・積算率・搭乗ボーナス（Phase2で自動計算に使用。ここでは保存のみ） */
  fopRules: {
    domesticMultiplier: number;
    asiaOceaniaMultiplier: number;
    otherIntlMultiplier: number;
    boardingBonusFlex: number;
    boardingBonusSaver: number;
  };
  marriottTable: Record<MarriottTier, number>;
  /** 設定値ごとの未確認フラグ（キー → フラグ） */
  flags: Record<string, ConfigFlag>;
}

export interface ExtraCost extends BaseEntity {
  date: string;
  category: 'hotel' | 'transport' | 'food' | 'other';
  amount: number;
  memo?: string;
  bookingId?: string;
}

export interface LSPEntry extends BaseEntity {
  date: string;
  points: number;
  category: 'domestic' | 'international' | 'jalcard' | 'other';
  status: 'planned' | 'confirmed';
  memo?: string;
}

/** アプリ全体の設定（データセットに依存しない） */
export interface AppSettings {
  homeAirport: string;
  selectedYear: number;
  selectedDataset: Dataset;
  /** アプリ導入前から持っているステイタス（手入力） */
  manualStatus: { tier: StatusTier | 'none'; validUntil: string | null };
  lastBackupAt: string | null;
  onboardedAt: string | null;
  recentRoutes: string[]; // "FUK-HND" 形式
}

export interface AllData {
  bookings: Booking[];
  segments: Segment[];
  bonuses: BonusFOP[];
  marriott: MarriottYear[];
  yearConfigs: YearConfig[];
  extraCosts: ExtraCost[];
  lsp: LSPEntry[];
}

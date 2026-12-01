/**
 * リポジトリ層
 * 画面やストアは Repository インターフェースだけを使う。
 * 実装は今は IndexedDB（Dexie）。将来 Supabase 等に差し替える場合も、この形を満たせばよい。
 */
import Dexie, { type Table } from 'dexie';
import type {
  AllData, AppSettings, Booking, BonusFOP, Dataset, ExtraCost, LSPEntry, MarriottYear, Segment, YearConfig,
} from '../domain/types';
import { SCHEMA_VERSION } from '../domain/types';
import { defaultSettings } from '../domain/defaults';
import { newId, nowIso } from '../domain/util';
import { MIGRATIONS, migrateData, type Migration } from './migrations';

export const APP_ID = 'sora-tabi-shugyo-note';

export interface BackupFile {
  app: typeof APP_ID;
  format: 1;
  schemaVersion: number;
  exportedAt: string;
  settings: AppSettings;
  tables: AllData;
}

export interface Snapshot {
  id: string;
  createdAt: string;
  reason: string;
  schemaVersion: number;
  json: string; // BackupFile の JSON
}

export interface InitResult {
  fromVersion: number;
  toVersion: number;
  migrated: boolean;
  snapshotId?: string;
}

export interface Repository {
  init(): Promise<InitResult>;
  loadAll(): Promise<AllData>;
  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<void>;
  /** 予約と、その予約に属する区間一式を保存（区間の追加・削除も反映） */
  saveBooking(b: Booking, segments: Segment[]): Promise<void>;
  saveSegments(segments: Segment[]): Promise<void>;
  deleteBooking(id: string): Promise<void>;
  deleteSegment(id: string): Promise<void>;
  saveYearConfig(c: YearConfig): Promise<void>;
  saveBonus(b: BonusFOP): Promise<void>;
  deleteBonus(id: string): Promise<void>;
  saveMarriott(m: MarriottYear): Promise<void>;
  saveExtraCost(e: ExtraCost): Promise<void>;
  saveLsp(e: LSPEntry): Promise<void>;
  deleteDataset(dataset: Dataset): Promise<void>;
  exportBackup(): Promise<BackupFile>;
  restoreBackup(file: unknown): Promise<void>;
  clearAll(): Promise<void>;
  listSnapshots(): Promise<Snapshot[]>;
  dataVersion(): Promise<number>;
}

interface MetaRow { key: string; value: unknown }

class SkyDB extends Dexie {
  bookings!: Table<Booking, string>;
  segments!: Table<Segment, string>;
  bonuses!: Table<BonusFOP, string>;
  marriott!: Table<MarriottYear, string>;
  yearConfigs!: Table<YearConfig, string>;
  extraCosts!: Table<ExtraCost, string>;
  lsp!: Table<LSPEntry, string>;
  meta!: Table<MetaRow, string>;
  snapshots!: Table<Snapshot, string>;

  constructor(name: string) {
    super(name);
    // Dexie のテーブル定義（インデックス）。データの形の変更は migrations.ts で行う。
    this.version(1).stores({
      bookings: 'id, dataset, reservedAt',
      segments: 'id, bookingId, dataset, flightDate, status',
      bonuses: 'id, dataset, year',
      marriott: 'id, dataset, year',
      yearConfigs: 'id, dataset, year',
      extraCosts: 'id, dataset, date',
      lsp: 'id, dataset, date',
      meta: 'key',
      snapshots: 'id, createdAt',
    });
  }
}

const DATA_TABLES = ['bookings', 'segments', 'bonuses', 'marriott', 'yearConfigs', 'extraCosts', 'lsp'] as const;
const MAX_SNAPSHOTS = 5;

export function isBackupFile(x: unknown): x is BackupFile {
  if (!x || typeof x !== 'object') return false;
  const f = x as Partial<BackupFile>;
  if (f.app !== APP_ID || typeof f.schemaVersion !== 'number' || !f.tables) return false;
  return DATA_TABLES.every((t) => Array.isArray((f.tables as unknown as Record<string, unknown>)[t]));
}

export class DexieRepository implements Repository {
  readonly db: SkyDB;
  private readonly target: number;
  private readonly migrations: Migration[];

  constructor(opts: { name?: string; targetVersion?: number; migrations?: Migration[] } = {}) {
    this.db = new SkyDB(opts.name ?? 'sora-tabi-shugyo-note');
    this.target = opts.targetVersion ?? SCHEMA_VERSION;
    this.migrations = opts.migrations ?? MIGRATIONS;
  }

  async dataVersion(): Promise<number> {
    const row = await this.db.meta.get('dataVersion');
    return typeof row?.value === 'number' ? row.value : 0;
  }

  async init(): Promise<InitResult> {
    await this.db.open();
    const from = await this.dataVersion();
    const hasData = (await this.db.segments.count()) + (await this.db.bookings.count()) + (await this.db.yearConfigs.count()) > 0;
    if (from === this.target || (!hasData && from === 0)) {
      if (from !== this.target) await this.db.meta.put({ key: 'dataVersion', value: this.target });
      return { fromVersion: from, toVersion: this.target, migrated: false };
    }
    if (from > this.target) {
      // 新しい版で保存されたデータを古い版で開いた：触らない
      return { fromVersion: from, toVersion: from, migrated: false };
    }
    // 移行の前に必ずスナップショット
    const snap = await this.takeSnapshot(`移行前 v${from} → v${this.target}`);
    const all = await this.loadAll();
    const migrated = migrateData(all, from, this.target, this.migrations);
    await this.db.transaction('rw', [...DATA_TABLES.map((t) => this.db.table(t)), this.db.meta], async () => {
      for (const t of DATA_TABLES) {
        await this.db.table(t).clear();
        await this.db.table(t).bulkPut(migrated[t]);
      }
      await this.db.meta.put({ key: 'dataVersion', value: this.target });
    });
    return { fromVersion: from, toVersion: this.target, migrated: true, snapshotId: snap.id };
  }

  async loadAll(): Promise<AllData> {
    const [bookings, segments, bonuses, marriott, yearConfigs, extraCosts, lsp] = await Promise.all([
      this.db.bookings.toArray(), this.db.segments.toArray(), this.db.bonuses.toArray(), this.db.marriott.toArray(),
      this.db.yearConfigs.toArray(), this.db.extraCosts.toArray(), this.db.lsp.toArray(),
    ]);
    return { bookings, segments, bonuses, marriott, yearConfigs, extraCosts, lsp };
  }

  async getSettings(): Promise<AppSettings> {
    const row = await this.db.meta.get('settings');
    return { ...defaultSettings(), ...((row?.value as Partial<AppSettings>) ?? {}) };
  }

  async saveSettings(s: AppSettings): Promise<void> {
    await this.db.meta.put({ key: 'settings', value: s });
  }

  async saveBooking(b: Booking, segments: Segment[]): Promise<void> {
    const t = nowIso();
    await this.db.transaction('rw', this.db.bookings, this.db.segments, async () => {
      await this.db.bookings.put({ ...b, updatedAt: t });
      const existing = await this.db.segments.where('bookingId').equals(b.id).primaryKeys();
      const keep = new Set(segments.map((s) => s.id));
      const removed = existing.filter((k) => !keep.has(k));
      if (removed.length) await this.db.segments.bulkDelete(removed);
      await this.db.segments.bulkPut(segments.map((s) => ({ ...s, bookingId: b.id, dataset: b.dataset, updatedAt: t })));
    });
  }

  async saveSegments(segments: Segment[]): Promise<void> {
    const t = nowIso();
    await this.db.segments.bulkPut(segments.map((s) => ({ ...s, updatedAt: t })));
  }

  async deleteBooking(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.bookings, this.db.segments, async () => {
      await this.db.segments.where('bookingId').equals(id).delete();
      await this.db.bookings.delete(id);
    });
  }

  async deleteSegment(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.bookings, this.db.segments, async () => {
      const s = await this.db.segments.get(id);
      await this.db.segments.delete(id);
      if (s && (await this.db.segments.where('bookingId').equals(s.bookingId).count()) === 0) {
        await this.db.bookings.delete(s.bookingId);
      }
    });
  }

  async saveYearConfig(c: YearConfig) { await this.db.yearConfigs.put({ ...c, updatedAt: nowIso() }); }
  async saveBonus(b: BonusFOP) { await this.db.bonuses.put({ ...b, updatedAt: nowIso() }); }
  async deleteBonus(id: string) { await this.db.bonuses.delete(id); }

  /** Marriott は 1年度1レコード。同じ年度・データセットの別IDがあれば保存を拒否する */
  async saveMarriott(m: MarriottYear) {
    const dup = (await this.db.marriott.where('year').equals(m.year).toArray()).find((x) => x.dataset === m.dataset && x.id !== m.id);
    if (dup) throw new Error(`${m.year}年度のMarriott記録は既にあります（1年度1件まで）`);
    await this.db.marriott.put({ ...m, updatedAt: nowIso() });
  }
  async saveExtraCost(e: ExtraCost) { await this.db.extraCosts.put({ ...e, updatedAt: nowIso() }); }
  async saveLsp(e: LSPEntry) { await this.db.lsp.put({ ...e, updatedAt: nowIso() }); }

  async deleteDataset(dataset: Dataset): Promise<void> {
    await this.db.transaction('rw', DATA_TABLES.map((t) => this.db.table(t)), async () => {
      for (const t of DATA_TABLES) await this.db.table(t).where('dataset').equals(dataset).delete();
    });
  }

  async exportBackup(): Promise<BackupFile> {
    return {
      app: APP_ID, format: 1, schemaVersion: await this.dataVersion() || this.target,
      exportedAt: nowIso(), settings: await this.getSettings(), tables: await this.loadAll(),
    };
  }

  async restoreBackup(file: unknown): Promise<void> {
    if (!isBackupFile(file)) throw new Error('このアプリのバックアップファイルではありません');
    if (file.schemaVersion > this.target) throw new Error('新しいバージョンのアプリで作られたバックアップです。アプリを更新してください');
    await this.takeSnapshot('復元の直前');
    const data = migrateData(file.tables, file.schemaVersion, this.target, this.migrations);
    await this.db.transaction('rw', [...DATA_TABLES.map((t) => this.db.table(t)), this.db.meta], async () => {
      for (const t of DATA_TABLES) {
        await this.db.table(t).clear();
        await this.db.table(t).bulkPut(data[t]);
      }
      await this.db.meta.put({ key: 'settings', value: { ...defaultSettings(), ...file.settings } });
      await this.db.meta.put({ key: 'dataVersion', value: this.target });
    });
  }

  async clearAll(): Promise<void> {
    await this.takeSnapshot('全削除の直前');
    await this.db.transaction('rw', [...DATA_TABLES.map((t) => this.db.table(t)), this.db.meta], async () => {
      for (const t of DATA_TABLES) await this.db.table(t).clear();
      const s = await this.getSettings();
      await this.db.meta.put({ key: 'settings', value: { ...defaultSettings(), lastBackupAt: s.lastBackupAt, onboardedAt: s.onboardedAt } });
    });
  }

  async listSnapshots(): Promise<Snapshot[]> {
    return (await this.db.snapshots.orderBy('createdAt').reverse().toArray());
  }

  private async takeSnapshot(reason: string): Promise<Snapshot> {
    const file = await this.exportBackup();
    const snap: Snapshot = { id: newId('snap'), createdAt: nowIso(), reason, schemaVersion: file.schemaVersion, json: JSON.stringify(file) };
    await this.db.snapshots.put(snap);
    const all = await this.db.snapshots.orderBy('createdAt').primaryKeys();
    if (all.length > MAX_SNAPSHOTS) await this.db.snapshots.bulkDelete(all.slice(0, all.length - MAX_SNAPSHOTS));
    return snap;
  }
}

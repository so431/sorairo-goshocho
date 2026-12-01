/**
 * データ移行（schemaVersion）
 * 形を変えるときは SCHEMA_VERSION を上げ、ここに「to: 新しい番号」の移行関数を足す。
 * 移行は純粋関数（AllData → AllData）。DBの移行にも、古いバックアップの復元にも同じ関数を使う。
 * 実行前には repository 側で必ず内部スナップショットを取る。
 */
import type { AllData } from '../domain/types';

export interface Migration {
  to: number;
  description: string;
  up: (data: AllData) => AllData;
}

/** v1 が最初の版。今後の変更はここに追記する */
export const MIGRATIONS: Migration[] = [];

export function migrateData(data: AllData, from: number, to: number, migrations: Migration[]): AllData {
  let cur: AllData = {
    bookings: [...(data.bookings ?? [])], segments: [...(data.segments ?? [])], bonuses: [...(data.bonuses ?? [])],
    marriott: [...(data.marriott ?? [])], yearConfigs: [...(data.yearConfigs ?? [])], extraCosts: [...(data.extraCosts ?? [])], lsp: [...(data.lsp ?? [])],
  };
  for (const m of [...migrations].sort((a, b) => a.to - b.to)) {
    if (m.to > from && m.to <= to) cur = m.up(cur);
  }
  // 全エンティティの schemaVersion を最新に揃える
  const stamp = <T extends { schemaVersion: number }>(arr: T[]) => arr.map((x) => ({ ...x, schemaVersion: to }));
  return {
    bookings: stamp(cur.bookings), segments: stamp(cur.segments), bonuses: stamp(cur.bonuses), marriott: stamp(cur.marriott),
    yearConfigs: stamp(cur.yearConfigs), extraCosts: stamp(cur.extraCosts), lsp: stamp(cur.lsp),
  };
}

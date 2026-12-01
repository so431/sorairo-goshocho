/**
 * Phase1 受け入れテスト T1〜T8
 * 実際の IndexedDB 実装（Dexie＋fake-indexeddb）を通して保存→読み込み→計算まで確認する。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DexieRepository } from '../src/data/repository';
import { newBooking, newSegment, confirmSegment, cancelSegment, markIrregular } from '../src/domain/factory';
import { summarizeYear, fingerprint, allocateFare } from '../src/domain/calc';
import type { AllData } from '../src/domain/types';

let repo: DexieRepository;
let n = 0;
const TODAY = '2027-03-01';

beforeEach(async () => {
  repo = new DexieRepository({ name: `test-${++n}` });
  await repo.init();
});

const sum = (data: AllData, year = 2027) => summarizeYear(data, year, 'real', TODAY);

describe('Phase1 受け入れテスト', () => {
  it('T1 予約済み区間（予定1,000FOP）→ 確定0／予約1,000／予約回数1', async () => {
    const b = newBooking('real', { fare: 20000 });
    await repo.saveBooking(b, [newSegment(b.id, 'real', { flightDate: '2027-04-10', plannedFop: 1000 })]);
    const s = sum(await repo.loadAll());
    expect(s.flight.confirmedFop).toBe(0);
    expect(s.flight.bookedFop).toBe(1000);
    expect(s.flight.bookedCount).toBe(1);
    expect(s.flight.confirmedCount).toBe(0);
  });

  it('T2 T1を実績確定（実際1,050FOP）→ 確定1,050／予約0／合計1,050（2,050にならない）', async () => {
    const b = newBooking('real', { fare: 20000 });
    const seg = newSegment(b.id, 'real', { flightDate: '2027-04-10', plannedFop: 1000 });
    await repo.saveBooking(b, [seg]);
    await repo.saveSegments([confirmSegment(seg, 1050, 425)]);
    const s = sum(await repo.loadAll());
    expect(s.flight.confirmedFop).toBe(1050);
    expect(s.flight.bookedFop).toBe(0);
    expect(s.stages.booked.totalFop).toBe(1050);
    expect(s.stages.booked.count).toBe(1);
    expect((await repo.loadAll()).segments).toHaveLength(1);
  });

  it('T3 予約済み区間（800FOP・20,000円）を取消、手数料3,000円 → FOP・回数0、費用3,000円のみ', async () => {
    const b = newBooking('real', { fare: 20000 });
    const seg = newSegment(b.id, 'real', { flightDate: '2027-05-01', plannedFop: 800 });
    await repo.saveBooking(b, [seg]);
    await repo.saveSegments([cancelSegment(seg, 3000)]);
    const s = sum(await repo.loadAll());
    expect(s.stages.withUnannounced.totalFop).toBe(0);
    expect(s.stages.withUnannounced.count).toBe(0);
    expect(s.costs.total).toBe(3000);
  });

  it('T4 予約済み区間が欠航、払戻20,000円 → FOP・回数0、払戻を記録、費用0', async () => {
    const b = newBooking('real', { fare: 20000 });
    const seg = newSegment(b.id, 'real', { flightDate: '2027-05-01', plannedFop: 800 });
    await repo.saveBooking(b, [seg]);
    await repo.saveSegments([markIrregular(seg, 20000)]);
    const data = await repo.loadAll();
    const s = sum(data);
    expect(s.stages.withUnannounced.totalFop).toBe(0);
    expect(s.stages.withUnannounced.count).toBe(0);
    expect(s.costs.refundTotal).toBe(20000);
    expect(data.segments[0].refundAmount).toBe(20000);
    expect(s.costs.total).toBe(0);
  });

  it('T5 往復1予約（40,000円・2区間）→ 年間支出40,000円、1区間20,000円', async () => {
    const b = newBooking('real', { fare: 40000 });
    const out = newSegment(b.id, 'real', { flightDate: '2027-06-01', origin: 'FUK', destination: 'HND', plannedFop: 1050 });
    const ret = newSegment(b.id, 'real', { flightDate: '2027-06-03', origin: 'HND', destination: 'FUK', plannedFop: 1050 });
    await repo.saveBooking(b, [out, ret]);
    const data = await repo.loadAll();
    const s = sum(data);
    expect(s.costs.total).toBe(40000);
    const shares = allocateFare(data.bookings[0], data.segments);
    expect(shares.get(out.id)).toBe(20000);
    expect(shares.get(ret.id)).toBe(20000);
  });

  it('T6 往路2027/12/31・復路2028/1/1（40,000円）→ 各年度に1回・20,000円', async () => {
    const b = newBooking('real', { fare: 40000 });
    await repo.saveBooking(b, [
      newSegment(b.id, 'real', { flightDate: '2027-12-31', plannedFop: 1050 }),
      newSegment(b.id, 'real', { flightDate: '2028-01-01', origin: 'HND', destination: 'FUK', plannedFop: 1050 }),
    ]);
    const data = await repo.loadAll();
    const y27 = sum(data, 2027), y28 = sum(data, 2028);
    expect(y27.stages.booked.count).toBe(1);
    expect(y27.costs.total).toBe(20000);
    expect(y28.stages.booked.count).toBe(1);
    expect(y28.costs.total).toBe(20000);
  });

  it('T7 搭乗日を過ぎた予約済み区間を放置 → 「予約済み」のまま（自動確定しない）', async () => {
    const b = newBooking('real', { fare: 20000 });
    const seg = newSegment(b.id, 'real', { flightDate: '2027-01-15', plannedFop: 1000 });
    await repo.saveBooking(b, [seg]);
    // アプリの再起動を模して、別インスタンスで開き直す
    const repo2 = new DexieRepository({ name: `test-${n}` });
    await repo2.init();
    const data = await repo2.loadAll();
    expect(data.segments[0].status).toBe('booked');
    const s = sum(data);
    expect(s.flight.confirmedFop).toBe(0);
    expect(s.flight.bookedFop).toBe(1000);
    expect(s.needsConfirmation.map((x) => x.id)).toEqual([seg.id]); // 「搭乗しましたか？」バッジの対象
  });

  it('T8 JSONバックアップ→全削除→復元 → 件数・FOP合計・費用合計がすべて一致', async () => {
    const b1 = newBooking('real', { fare: 40000 });
    const s1 = newSegment(b1.id, 'real', { flightDate: '2027-02-01', plannedFop: 1050 });
    const s2 = newSegment(b1.id, 'real', { flightDate: '2027-02-02', plannedFop: 1050 });
    await repo.saveBooking(b1, [s1, s2]);
    await repo.saveSegments([confirmSegment(s1, 1100, 425)]);
    const b2 = newBooking('real', { fare: 20000 });
    const s3 = newSegment(b2.id, 'real', { flightDate: '2027-12-31', plannedFop: 800 });
    await repo.saveBooking(b2, [s3]);
    await repo.saveSegments([cancelSegment(s3, 3000)]);

    const before = fingerprint(await repo.loadAll(), 'real', TODAY);
    const json = JSON.stringify(await repo.exportBackup());
    await repo.clearAll();
    expect(fingerprint(await repo.loadAll(), 'real', TODAY).counts.segments).toBe(0);
    await repo.restoreBackup(JSON.parse(json));
    const after = fingerprint(await repo.loadAll(), 'real', TODAY);
    expect(after).toEqual(before);
    expect(before.fop).toBe(2150);
    expect(before.cost).toBe(43000);
  });
});

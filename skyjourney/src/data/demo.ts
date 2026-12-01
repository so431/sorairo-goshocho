/**
 * デモ年度用のデータ。dataset = 'demo' に完全に隔離され、実データの集計には一切入らない。
 * 設定画面からワンタップで作成・削除できる。
 */
import type { Booking, Segment, YearConfig } from '../domain/types';
import { newBooking, newSegment, confirmSegment } from '../domain/factory';
import { defaultYearConfig } from '../domain/defaults';

export function buildDemo(year = 2027): { config: YearConfig; items: { booking: Booking; segments: Segment[] }[] } {
  const config: YearConfig = { ...defaultYearConfig(year, 'demo'), budget: 1_500_000 };
  const items: { booking: Booking; segments: Segment[] }[] = [];
  const add = (fare: number, reservedAt: string, legs: Partial<Segment>[], paid = true) => {
    const b = newBooking('demo', { fare, reservedAt, payments: paid ? [{ id: `p${items.length}`, date: reservedAt, amount: fare }] : [], memo: 'デモデータ' });
    items.push({ booking: b, segments: legs.map((l) => newSegment(b.id, 'demo', l)) });
  };
  const leg = (date: string, no: string, o: string, d: string, fop: number, miles: number, dep: string, arr: string): Partial<Segment> =>
    ({ flightDate: date, flightNo: no, origin: o, destination: d, plannedFop: fop, plannedMiles: miles, departureTime: dep, arrivalTime: arr, fareType: 'セイバー', segmentMiles: Math.round(miles / 0.75) });

  add(36800, `${year - 1}-11-20`, [leg(`${year}-01-10`, 'JL306', 'FUK', 'HND', 1050, 425, '07:35', '09:10'), leg(`${year}-01-10`, 'JL917', 'HND', 'OKA', 1676, 738, '11:20', '14:05')]);
  add(31200, `${year - 1}-12-02`, [leg(`${year}-02-14`, 'JL3633', 'FUK', 'ITM', 630, 215, '08:10', '09:20'), leg(`${year}-02-14`, 'JL3634', 'ITM', 'FUK', 630, 215, '18:40', '19:55')]);
  add(52400, `${year}-01-08`, [leg(`${year}-12-20`, 'JL330', 'FUK', 'HND', 1050, 425, '19:00', '20:35'), leg(`${year}-12-21`, 'JL501', 'HND', 'CTS', 965, 382, '08:00', '09:35')], false);

  // 1件目の往路だけ積算確定にしておく
  items[0].segments[0] = confirmSegment(items[0].segments[0], 1050, 425, `${year}-01-14`);
  return { config, items };
}

import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import type { Booking, Segment, SegmentStatus } from '../domain/types';
import { allocateFare, segmentFop, segOrder } from '../domain/calc';
import { PURPOSE_LABEL, STATUS_LABEL } from '../domain/defaults';
import { fmtDateWd, fmtNum, fmtYen, yearOf } from '../domain/util';
import { Suitcase } from '../ui/Art';

type Filter = 'all' | 'active' | 'confirmed' | 'void';
const FILTERS: [Filter, string][] = [['all', 'すべて'], ['active', '予約中'], ['confirmed', '確定'], ['void', '取消・欠航']];
const match = (f: Filter, s: SegmentStatus) =>
  f === 'all' || (f === 'active' && ['booked', 'flown', 'considering'].includes(s)) || (f === 'confirmed' && s === 'confirmed') || (f === 'void' && ['cancelled', 'irregular'].includes(s));

const STATUS_STYLE: Record<SegmentStatus, string> = {
  considering: 'bg-ivory-2 text-ink-2 dark:bg-night-3 dark:text-ink-3',
  booked: 'bg-shu-soft text-shu dark:bg-shu/20 dark:text-shu-pink',
  flown: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  confirmed: 'bg-shu text-white',
  irregular: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  cancelled: 'bg-ivory-3 text-ink-2 line-through dark:bg-night-4 dark:text-ink-3',
};

export function Records({ onOpenSegment, onConfirm, onEditBooking, onAdd }: {
  onOpenSegment: (s: Segment) => void; onConfirm: (s: Segment) => void; onEditBooking: (id: string) => void; onAdd: () => void;
}) {
  const { data, year, dataset, today } = useStore();
  const [filter, setFilter] = useState<Filter>('all');

  const groups = useMemo(() => {
    const segs = data.segments.filter((s) => s.dataset === dataset);
    const byBooking = new Map<string, Segment[]>();
    segs.forEach((s) => byBooking.set(s.bookingId, [...(byBooking.get(s.bookingId) ?? []), s]));
    const out: { booking: Booking; segs: Segment[] }[] = [];
    for (const b of data.bookings.filter((x) => x.dataset === dataset)) {
      const ss = (byBooking.get(b.id) ?? []).sort(segOrder);
      if (!ss.some((s) => yearOf(s.flightDate) === year)) continue;
      if (!ss.some((s) => match(filter, s.status))) continue;
      out.push({ booking: b, segs: ss });
    }
    return out.sort((a, b) => a.segs[0].flightDate.localeCompare(b.segs[0].flightDate));
  }, [data, dataset, year, filter]);

  return (
    <div className="pb-6">
      <div className="sticky top-0 z-10 -mx-4 mb-3 flex gap-2 overflow-x-auto bg-ivory/95 px-4 py-2 backdrop-blur dark:bg-night/95" role="group" aria-label="絞り込み">
        {FILTERS.map(([k, l]) => <button key={k} className="chip-btn flex-none" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {groups.length === 0 ? (
        <div className="card mt-6 flex flex-col items-center gap-3 p-8 text-center">
          <Suitcase className="w-16" />
          <p className="font-bold">{year}年の記録はまだありません</p>
          <p className="text-[14px] text-ink-3">航空券を予約したら、中央の＋から登録します。往復や乗継も1回でまとめて登録できます。</p>
          <button className="btn-primary" onClick={onAdd}>＋航空券を登録</button>
        </div>
      ) : (
        <ul className="space-y-4">
          {groups.map(({ booking, segs }) => {
            const shares = allocateFare(booking, data.segments);
            return (
              <li key={booking.id} className="card ticket overflow-hidden" style={{ ['--notch' as string]: '46px' }}>
                <button className="flex min-h-[56px] w-full items-center gap-2 px-4 py-2 text-left" onClick={() => onEditBooking(booking.id)} aria-label="予約を編集">
                  <span className="chip bg-gold/25 text-gold-deep dark:text-gold-2">{PURPOSE_LABEL[booking.purpose]}</span>
                  <span className="flex-1 truncate text-[14px] text-ink-2 dark:text-ink-3">予約 {booking.reservedAt.replace(/-/g, '/')}{booking.pnr ? `・${booking.pnr}` : ''}</span>
                  <span className="num text-[17px] font-bold">{fmtYen(booking.fare)}</span>
                  <span className="text-ink-3" aria-hidden="true">›</span>
                </button>
                <div className="perf mx-4" />
                <ul>
                  {segs.map((s) => {
                    const other = yearOf(s.flightDate) !== year;
                    const needAsk = s.status === 'booked' && s.flightDate < today;
                    const canConfirm = s.status === 'booked' || s.status === 'flown';
                    return (
                      <li key={s.id} className={`flex items-center gap-2 border-b border-ivory-2 px-4 py-2 last:border-0 dark:border-night-3 ${other ? 'opacity-50' : ''}`}>
                        <button className="flex min-h-[56px] flex-1 items-center gap-3 text-left" onClick={() => onOpenSegment(s)}>
                          <div className="w-[78px] flex-none">
                            <p className="num text-[14px] font-bold">{fmtDateWd(s.flightDate)}</p>
                            <p className="text-[14px] text-ink-3">{s.flightNo || '—'}</p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="num text-[19px] font-bold leading-tight">{s.origin}<span className="mx-1 text-gold">✈︎</span>{s.destination}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                              <span className={`chip min-h-[24px] px-2 ${STATUS_STYLE[s.status]}`}>{STATUS_LABEL[s.status]}</span>
                              {needAsk && <span className="chip min-h-[24px] bg-amber-200 px-2 text-amber-900">搭乗しましたか？</span>}
                              {other && <span className="text-[14px] text-ink-3">{yearOf(s.flightDate)}年度</span>}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="num text-[17px] font-bold">{fmtNum(s.status === 'considering' ? s.plannedFop : segmentFop(s))}</p>
                            <p className="text-[14px] text-ink-3">{s.status === 'confirmed' ? '確定FOP' : s.status === 'considering' ? '検討中' : ['cancelled', 'irregular'].includes(s.status) ? '計上なし' : '予定FOP'}</p>
                            <p className="num text-[14px] text-ink-3">{fmtYen(shares.get(s.id) ?? 0)}</p>
                          </div>
                        </button>
                        {canConfirm && (
                          <button className="min-h-[44px] flex-none rounded-full bg-shu px-3 text-[14px] font-bold text-white" onClick={() => onConfirm(s)} aria-label="実績確定">確定</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {booking.memo && <p className="px-4 pb-3 text-[14px] text-ink-3">📝 {booking.memo}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

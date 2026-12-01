import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import type { Segment } from '../domain/types';
import { cancelSegment, confirmSegment, markFlown, markIrregular, revertToBooked } from '../domain/factory';
import { allocateFare } from '../domain/calc';
import { STATUS_LABEL } from '../domain/defaults';
import { airportName } from '../domain/airports';
import { fmtDateWd, fmtNum, fmtYen, todayLocal } from '../domain/util';
import { NumberInput, Sheet } from '../ui/kit';

type Mode = 'menu' | 'confirm' | 'cancel' | 'irregular' | 'delete';

export function SegmentSheet({ seg, onClose, onEditBooking, initialMode = 'menu' }: {
  seg: Segment | null; onClose: () => void; onEditBooking: (bookingId: string) => void; initialMode?: Mode;
}) {
  const st = useStore();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [fop, setFop] = useState<number | null>(0);
  const [miles, setMiles] = useState<number | null>(0);
  const [date, setDate] = useState(todayLocal());
  const [money, setMoney] = useState<number | null>(0);

  useEffect(() => {
    if (!seg) return;
    setMode(initialMode);
    setFop(seg.actualFop ?? seg.plannedFop);
    setMiles(seg.actualMiles ?? seg.plannedMiles);
    setDate(todayLocal());
    setMoney(0);
  }, [seg, initialMode]);

  if (!seg) return null;
  const booking = st.data.bookings.find((b) => b.id === seg.bookingId);
  const share = booking ? allocateFare(booking, st.data.segments).get(seg.id) ?? 0 : 0;
  const past = seg.flightDate < st.today;
  const apply = async (next: Segment, label: string) => { if (await st.saveSegments([next], label)) onClose(); };

  const header = (
    <div className="card ticket mb-4 p-4" style={{ ['--notch' as string]: '50%' }}>
      <div className="flex items-center justify-between text-[14px] text-ink-2 dark:text-ink-3">
        <span className="num font-bold">{fmtDateWd(seg.flightDate)}</span>
        <span className="chip bg-ivory-2 dark:bg-night-3">{STATUS_LABEL[seg.status]}</span>
      </div>
      <p className="num mt-1 text-[28px] font-bold">{seg.origin} → {seg.destination}</p>
      <p className="text-[14px] text-ink-3">{airportName(seg.origin)} → {airportName(seg.destination)}・{seg.flightNo || '便名未入力'}</p>
      <p className="mt-1 text-[14px]">予定 {fmtNum(seg.plannedFop)} FOP{seg.actualFop != null ? `／実際 ${fmtNum(seg.actualFop)} FOP` : ''}・按分代金 {fmtYen(share)}</p>
    </div>
  );

  let body;
  if (mode === 'confirm') {
    const delta = (fop ?? 0) - seg.plannedFop;
    body = (
      <div className="space-y-3">
        <p className="text-[15px]">JALマイレージバンクに積算された値に直して確定してください。初期値は予定値です。</p>
        <label className="field">実際の積算FOP<NumberInput value={fop} onChange={setFop} suffix="FOP" ariaLabel="実際の積算FOP" /></label>
        <label className="field">実際の積算マイル<NumberInput value={miles} onChange={setMiles} suffix="マイル" ariaLabel="実際の積算マイル" /></label>
        <label className="field">確定日<input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <div className="rounded-2xl bg-ivory-2 p-3 text-[14px] dark:bg-night-3">
          <p>予約側：<b className="num">−{fmtNum(seg.status === 'confirmed' ? 0 : seg.plannedFop)}</b> FOP ／ 確定側：<b className="num text-shu">＋{fmtNum(fop ?? 0)}</b> FOP</p>
          <p className="text-ink-3">この区間は確定側だけに入ります（二重計上されません）{delta !== 0 ? `。予定との差 ${delta > 0 ? '+' : ''}${fmtNum(delta)}` : ''}</p>
        </div>
        <button className="btn-primary w-full" onClick={() => apply(confirmSegment(seg, fop ?? 0, miles ?? 0, date), '実績確定')}>この内容で確定する</button>
      </div>
    );
  } else if (mode === 'cancel') {
    body = (
      <div className="space-y-3">
        <p className="text-[15px]">キャンセルするとFOP・回数は0になり、費用は<b>取消手数料だけ</b>を計上します。</p>
        <label className="field">取消手数料<NumberInput value={money} onChange={setMoney} suffix="円" ariaLabel="取消手数料" /></label>
        <button className="btn-primary w-full" onClick={() => apply(cancelSegment(seg, money ?? 0), 'キャンセル')}>キャンセルとして記録</button>
      </div>
    );
  } else if (mode === 'irregular') {
    body = (
      <div className="space-y-3">
        <p className="text-[15px]">欠航はFOP・回数0。払戻額を記録し、按分代金から払戻額を引いた残り（通常0円）を費用にします。</p>
        <label className="field">払戻額<NumberInput value={money} onChange={setMoney} suffix="円" ariaLabel="払戻額" /></label>
        <button className="btn-line" onClick={() => setMoney(share)}>按分代金と同額（{fmtYen(share)}）</button>
        <button className="btn-primary w-full" onClick={() => apply(markIrregular(seg, money ?? 0), '欠航')}>欠航として記録</button>
      </div>
    );
  } else if (mode === 'delete') {
    body = (
      <div className="space-y-3">
        <p className="text-[15px]">この区間の記録を削除します。キャンセルや欠航は削除せず、状態として残すのがおすすめです。</p>
        <button className="btn-danger w-full" onClick={async () => { if (await st.run('区間の削除', () => st.repo.deleteSegment(seg.id))) onClose(); }}>削除する</button>
      </div>
    );
  } else {
    const can = (s: Segment['status'][]) => s.includes(seg.status);
    body = (
      <div className="grid gap-2">
        {past && seg.status === 'booked' && <p className="rounded-2xl bg-amber-100 p-3 text-[14px] font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">搭乗日を過ぎています。搭乗しましたか？</p>}
        {can(['booked', 'flown', 'confirmed']) && <button className="btn-primary" onClick={() => setMode('confirm')}>{seg.status === 'confirmed' ? '確定値を修正' : '実績確定（積算値を入力）'}</button>}
        {can(['booked']) && <button className="btn-ghost" onClick={() => apply(markFlown(seg), '搭乗済み')}>搭乗済み・積算待ちにする</button>}
        {can(['considering']) && <button className="btn-primary" onClick={() => apply({ ...seg, status: 'booked' }, '予約済み')}>予約済みにする</button>}
        {can(['flown', 'confirmed', 'irregular', 'cancelled']) && <button className="btn-ghost" onClick={() => apply(revertToBooked(seg), '予約済みに戻す')}>予約済みに戻す</button>}
        {can(['booked', 'flown', 'considering']) && <button className="btn-line" onClick={() => setMode('cancel')}>キャンセル（取消手数料）</button>}
        {can(['booked', 'flown']) && <button className="btn-line" onClick={() => setMode('irregular')}>欠航（払戻）</button>}
        <button className="btn-line" onClick={() => onEditBooking(seg.bookingId)}>この予約を編集</button>
        <button className="btn-danger" onClick={() => setMode('delete')}>区間を削除</button>
      </div>
    );
  }

  const titles: Record<Mode, string> = { menu: '記録', confirm: '実績確定', cancel: 'キャンセル', irregular: '欠航', delete: '区間の削除' };
  return (
    <Sheet open={!!seg} onClose={onClose} title={titles[mode]}>
      {header}
      {body}
      {mode !== 'menu' && initialMode === 'menu' && <button className="btn-ghost mt-3 w-full" onClick={() => setMode('menu')}>もどる</button>}
    </Sheet>
  );
}

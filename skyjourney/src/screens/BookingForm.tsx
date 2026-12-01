import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import type { Allocation, Booking, CabinClass, Purpose, Segment } from '../domain/types';
import { newBooking, newSegment, reverseOf } from '../domain/factory';
import { allocateFare } from '../domain/calc';
import { CABIN_LABEL, JAL_GROUP_CARRIERS, PURPOSE_LABEL, STATUS_LABEL } from '../domain/defaults';
import { AIRPORTS, DEFAULT_ROUTES, airportName } from '../domain/airports';
import { fmtYen, newId, todayLocal } from '../domain/util';
import { NumberInput, Sheet } from '../ui/kit';

export interface BookingDraft { booking: Booking; segments: Segment[] }

export function BookingForm({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: BookingDraft | null }) {
  const st = useStore();
  const [b, setB] = useState<Booking>(() => newBooking(st.dataset));
  const [segs, setSegs] = useState<Segment[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const isEdit = !!initial;

  useEffect(() => {
    if (!open) return;
    if (initial) { setB(structuredClone(initial.booking)); setSegs(structuredClone(initial.segments)); }
    else {
      const nb = newBooking(st.dataset);
      const home = st.settings.homeAirport || 'FUK';
      const defDate = st.year === Number(todayLocal().slice(0, 4)) ? todayLocal() : `${st.year}-01-01`;
      setB(nb);
      setSegs([newSegment(nb.id, st.dataset, { origin: home, destination: home === 'HND' ? 'FUK' : 'HND', flightDate: defDate })]);
    }
    setErrors([]);
  }, [open, initial, st.dataset, st.settings.homeAirport, st.year]);

  const shares = useMemo(() => allocateFare(b, segs), [b, segs]);
  const manualSum = segs.reduce((a, s) => a + (b.manualAllocation[s.id] ?? 0), 0);
  const paid = b.payments.reduce((a, p) => a + (p.amount || 0), 0);

  const setSeg = (id: string, patch: Partial<Segment>) => setSegs((arr) => arr.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const addSeg = () => setSegs((arr) => {
    const last = arr[arr.length - 1];
    return [...arr, last ? reverseOf(last, { flightDate: last.flightDate }) : newSegment(b.id, st.dataset)];
  });
  const removeSeg = (id: string) => setSegs((arr) => arr.filter((s) => s.id !== id));

  const validate = (): string[] => {
    const e: string[] = [];
    if (!b.reservedAt) e.push('予約日を入力してください');
    if (segs.length === 0) e.push('区間を1つ以上入力してください');
    segs.forEach((s, i) => {
      const n = `区間${i + 1}`;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.flightDate)) e.push(`${n}：搭乗日を入力してください`);
      if (!/^[A-Z]{3}$/.test(s.origin)) e.push(`${n}：出発空港はIATAコード3文字で入力してください`);
      if (!/^[A-Z]{3}$/.test(s.destination)) e.push(`${n}：到着空港はIATAコード3文字で入力してください`);
      if (s.origin === s.destination) e.push(`${n}：出発と到着が同じです`);
    });
    if (b.allocation === 'manual' && manualSum !== b.fare) e.push(`手動按分の合計（${fmtYen(manualSum)}）が代金（${fmtYen(b.fare)}）と一致しません`);
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    if (e.length) return;
    setSaving(true);
    const ok = await st.saveBooking(b, segs.map((s) => ({ ...s, bookingId: b.id, dataset: b.dataset })));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={isEdit ? '予約を編集' : '航空券を登録'}
      footer={<div className="flex gap-2"><button className="btn-ghost flex-1" onClick={onClose}>やめる</button><button className="btn-primary flex-[2]" onClick={save} disabled={saving}>{saving ? '保存中…' : isEdit ? '保存する' : '登録する'}</button></div>}>
      {st.dataset === 'demo' && <p className="mb-3 rounded-2xl bg-amber-100 p-3 text-[14px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">デモ年度に登録します（実データには入りません）</p>}

      {/* ---- 予約（PNR）---- */}
      <div className="card ticket mb-4 space-y-3 p-4" style={{ ['--notch' as string]: '40px' }}>
        <p className="text-[14px] font-bold tracking-widest text-gold-deep">RESERVATION</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="field">予約日<input className="input" type="date" value={b.reservedAt} onChange={(e) => setB({ ...b, reservedAt: e.target.value })} /></label>
          <label className="field">予約番号（任意）<input className="input" value={b.pnr ?? ''} onChange={(e) => setB({ ...b, pnr: e.target.value })} /></label>
        </div>
        <label className="field">航空券代金（往復でもまとめて1回）<NumberInput value={b.fare} onChange={(v) => setB({ ...b, fare: v ?? 0 })} suffix="円" ariaLabel="航空券代金" /></label>

        <div>
          <p className="label-sm mb-1">支払</p>
          {b.payments.map((p) => (
            <div key={p.id} className="mb-2 grid grid-cols-[1fr_1fr_44px] gap-2">
              <input className="input" type="date" aria-label="支払日" value={p.date} onChange={(e) => setB({ ...b, payments: b.payments.map((x) => (x.id === p.id ? { ...x, date: e.target.value } : x)) })} />
              <NumberInput value={p.amount} ariaLabel="支払額" suffix="円" onChange={(v) => setB({ ...b, payments: b.payments.map((x) => (x.id === p.id ? { ...x, amount: v ?? 0 } : x)) })} />
              <button className="h-12 w-11 rounded-2xl bg-ivory-2 text-[20px] dark:bg-night-3" aria-label="支払を削除" onClick={() => setB({ ...b, payments: b.payments.filter((x) => x.id !== p.id) })}>×</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button className="btn-line" onClick={() => setB({ ...b, payments: [...b.payments, { id: newId('pay'), date: todayLocal(), amount: Math.max(0, b.fare - paid) }] })}>＋支払を追加</button>
            {b.fare > paid && <button className="btn-line" onClick={() => setB({ ...b, payments: [{ id: newId('pay'), date: b.reservedAt || todayLocal(), amount: b.fare }] })}>全額支払済み</button>}
          </div>
          <p className="mt-1 text-[14px] text-ink-3">支払済み {fmtYen(paid)} ／ 未払い {fmtYen(Math.max(0, b.fare - paid))}</p>
        </div>

        <div>
          <p className="label-sm mb-1">目的</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PURPOSE_LABEL) as Purpose[]).map((p) => (
              <button key={p} className="chip-btn" aria-pressed={b.purpose === p} onClick={() => setB({ ...b, purpose: p })}>{PURPOSE_LABEL[p]}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="label-sm mb-1">代金の区間への按分</p>
          <div className="flex flex-wrap gap-2">
            {([['equal', '均等'], ['fop', 'FOP比'], ['manual', '手動']] as [Allocation, string][]).map(([k, l]) => (
              <button key={k} className="chip-btn" aria-pressed={b.allocation === k} onClick={() => setB({ ...b, allocation: k })}>{l}</button>
            ))}
          </div>
        </div>
        <label className="field">メモ<textarea className="input min-h-[64px] py-2" value={b.memo ?? ''} onChange={(e) => setB({ ...b, memo: e.target.value })} /></label>
      </div>

      {/* ---- 区間 ---- */}
      {segs.map((s, i) => (
        <SegmentEditor key={s.id} idx={i} seg={s} share={shares.get(s.id) ?? 0} allocation={b.allocation}
          manual={b.manualAllocation[s.id] ?? 0}
          onManual={(v) => setB({ ...b, manualAllocation: { ...b.manualAllocation, [s.id]: v } })}
          recent={st.settings.recentRoutes} isEdit={isEdit}
          onChange={(p) => setSeg(s.id, p)} onRemove={segs.length > 1 ? () => removeSeg(s.id) : undefined} />
      ))}
      <button className="btn-line mb-3 w-full" onClick={addSeg}>＋区間を追加（乗継・復路）</button>
      {b.allocation === 'manual' && <p className={`mb-3 text-[14px] ${manualSum === b.fare ? 'text-ink-3' : 'font-bold text-shu'}`}>手動按分の合計 {fmtYen(manualSum)} ／ 代金 {fmtYen(b.fare)}</p>}

      {errors.length > 0 && (
        <ul className="mb-3 space-y-1 rounded-2xl bg-shu-soft p-3 text-[14px] font-bold text-shu dark:bg-shu/20 dark:text-shu-pink" role="alert">
          {errors.map((e) => <li key={e}>・{e}</li>)}
        </ul>
      )}
      <datalist id="airports">{Object.entries(AIRPORTS).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</datalist>
    </Sheet>
  );
}

function SegmentEditor({ idx, seg, share, allocation, manual, onManual, recent, isEdit, onChange, onRemove }: {
  idx: number; seg: Segment; share: number; allocation: Allocation; manual: number; onManual: (v: number) => void;
  recent: string[]; isEdit: boolean; onChange: (p: Partial<Segment>) => void; onRemove?: () => void;
}) {
  const routes = [...new Set([...recent, ...DEFAULT_ROUTES])].slice(0, 6);
  const code = (v: string) => v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const editableStatus = seg.status === 'considering' || seg.status === 'booked';
  return (
    <div className="card mb-3 space-y-3 p-4">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-bold">区間{idx + 1}</p>
        {onRemove && <button className="min-h-[44px] px-2 text-[14px] font-bold text-shu" onClick={onRemove}>この区間を削除</button>}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="最近使った区間">
        {routes.map((r) => {
          const [o, d] = r.split('-');
          return <button key={r} className="chip-btn flex-none" aria-pressed={seg.origin === o && seg.destination === d} onClick={() => onChange({ origin: o, destination: d })}>{o}→{d}</button>;
        })}
      </div>
      <div className="grid grid-cols-[1fr_48px_1fr] items-end gap-2">
        <label className="field">出発<input className="input num text-center text-[20px] font-bold uppercase tracking-widest" list="airports" value={seg.origin} onChange={(e) => onChange({ origin: code(e.target.value) })} /><span className="text-center text-[14px] font-normal text-ink-3">{airportName(seg.origin)}</span></label>
        <button className="mb-6 grid h-12 w-12 place-items-center rounded-full bg-gold text-[20px] text-night" aria-label="出発地と到着地を入れ替え" onClick={() => onChange({ origin: seg.destination, destination: seg.origin })}>⇄</button>
        <label className="field">到着<input className="input num text-center text-[20px] font-bold uppercase tracking-widest" list="airports" value={seg.destination} onChange={(e) => onChange({ destination: code(e.target.value) })} /><span className="text-center text-[14px] font-normal text-ink-3">{airportName(seg.destination)}</span></label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="field">搭乗日<input className="input" type="date" value={seg.flightDate} onChange={(e) => onChange({ flightDate: e.target.value })} /></label>
        <label className="field">便名<input className="input uppercase" placeholder="JL306" value={seg.flightNo} onChange={(e) => onChange({ flightNo: e.target.value.toUpperCase() })} /></label>
        <label className="field">出発時刻<input className="input" type="time" value={seg.departureTime ?? ''} onChange={(e) => onChange({ departureTime: e.target.value })} /></label>
        <label className="field">到着時刻<input className="input" type="time" value={seg.arrivalTime ?? ''} onChange={(e) => onChange({ arrivalTime: e.target.value })} /></label>
        <label className="field">販売航空会社<input className="input uppercase" value={seg.marketingCarrier} onChange={(e) => onChange({ marketingCarrier: e.target.value.toUpperCase() })} /></label>
        <label className="field">運航会社<input className="input uppercase" value={seg.operatingCarrier} onChange={(e) => { const c = e.target.value.toUpperCase(); onChange({ operatingCarrier: c, jalGroup: JAL_GROUP_CARRIERS.includes(c) }); }} /></label>
        <label className="field">座席クラス
          <select className="input" value={seg.cabin} onChange={(e) => onChange({ cabin: e.target.value as CabinClass })}>
            {(Object.keys(CABIN_LABEL) as CabinClass[]).map((c) => <option key={c} value={c}>{CABIN_LABEL[c]}</option>)}
          </select>
        </label>
        <label className="field">運賃種別<input className="input" placeholder="セイバー" value={seg.fareType} onChange={(e) => onChange({ fareType: e.target.value })} /></label>
        <label className="field">区間マイル<NumberInput value={seg.segmentMiles} onChange={(v) => onChange({ segmentMiles: v })} ariaLabel="区間マイル" /></label>
        <label className="field">予定マイル<NumberInput value={seg.plannedMiles} onChange={(v) => onChange({ plannedMiles: v ?? 0 })} ariaLabel="予定マイル" /></label>
      </div>
      <label className="field">予定FOP<NumberInput value={seg.plannedFop} onChange={(v) => onChange({ plannedFop: v ?? 0 })} suffix="FOP" ariaLabel="予定FOP" />
        <span className="text-[14px] font-normal text-ink-3">今は手入力です。運賃と区間マイルからの自動計算（計算式の表示つき）はPhase2で追加します。</span>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl bg-ivory-2 px-3 text-[15px] font-bold dark:bg-night-3">JALグループ便<input type="checkbox" className="h-6 w-6 accent-[#B8282E]" checked={seg.jalGroup} onChange={(e) => onChange({ jalGroup: e.target.checked })} /></label>
        <label className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl bg-ivory-2 px-3 text-[15px] font-bold dark:bg-night-3">回数に数える<input type="checkbox" className="h-6 w-6 accent-[#B8282E]" checked={seg.countEligible} onChange={(e) => onChange({ countEligible: e.target.checked })} /></label>
      </div>
      {editableStatus ? (
        <div className="flex gap-2">
          {(['booked', 'considering'] as const).map((k) => <button key={k} className="chip-btn flex-1 justify-center" aria-pressed={seg.status === k} onClick={() => onChange({ status: k })}>{STATUS_LABEL[k]}</button>)}
        </div>
      ) : (
        <p className="rounded-2xl bg-ivory-2 p-3 text-[14px] dark:bg-night-3">状態：<b>{STATUS_LABEL[seg.status]}</b>（変更は記録カードから）</p>
      )}
      {seg.status === 'considering' && <p className="text-[14px] text-ink-3">検討中の区間はFOP・回数・費用のどれにも計上しません。</p>}
      {allocation === 'manual'
        ? <label className="field">この区間の代金<NumberInput value={manual} onChange={(v) => onManual(v ?? 0)} suffix="円" ariaLabel="この区間の代金" /></label>
        : <p className="text-[14px] text-ink-3">この区間への按分：<b className="num">{fmtYen(share)}</b></p>}
      <label className="field">メモ<input className="input" value={seg.memo ?? ''} onChange={(e) => onChange({ memo: e.target.value })} /></label>
      {isEdit && null}
    </div>
  );
}

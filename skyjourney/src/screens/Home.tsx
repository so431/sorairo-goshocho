import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { summarizeYear, judgeTier, routeText, currentValidStatus, efficiency, highestTier, type Totals, type YearSummary } from '../domain/calc';
import { goalName, tierName, STATUS_LABEL } from '../domain/defaults';
import { airportName } from '../domain/airports';
import { fmtNum, fmtYen, fmtDate, fmtDateWd, daysBetween } from '../domain/util';
import type { Segment, StatusTier, Threshold } from '../domain/types';
import { Ring, COLORS, type RingPart } from '../ui/Ring';
import { Stat } from '../ui/kit';
import { Plane, SkyScene, Suitcase } from '../ui/Art';

export function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
}

export function Home({ onOpenSegment, onAdd, goSettings }: { onOpenSegment: (s: Segment) => void; onAdd: () => void; goSettings: () => void }) {
  const st = useStore();
  const { data, year, dataset, today, settings } = st;
  const sum = useMemo(() => summarizeYear(data, year, dataset, today), [data, year, dataset, today]);
  const valid = useMemo(() => currentValidStatus(data, dataset, today, settings.manualStatus), [data, dataset, today, settings.manualStatus]);
  const [withExtra, setWithExtra] = useState(false);
  const eff = efficiency(sum, withExtra);
  const cfg = sum.config;
  const goal = cfg.goal;
  const refTier: StatusTier = goal === 'none' ? 'crystal' : goal;
  const th = cfg.thresholds[refTier];

  // ボーナスの内訳（リングの色分け用）
  const mar = data.marriott.find((m) => m.year === year && m.dataset === dataset);
  const marFop = mar ? (mar.confirmedFop ?? mar.plannedFop) : 0;
  const bon = data.bonuses.filter((b) => b.year === year && b.dataset === dataset && b.status !== 'unannounced');
  const bonusFor = (k: 'totalFop' | 'jalFop') => bon.filter((b) => b.inclusion[k]).reduce((a, b) => a + b.fop, 0);
  const isDM = refTier === 'diamondMetal';

  const fopOuter: RingPart[] = [
    { value: isDM ? sum.flight.confirmedJalFop : sum.flight.confirmedFop, color: COLORS.confirmed, label: '確定' },
    { value: isDM ? sum.flight.bookedJalFop : sum.flight.bookedFop, color: COLORS.booked, label: '予約' },
    { value: !isDM && mar?.inclusion.totalFop ? marFop : 0, color: COLORS.marriott, label: 'Marriott' },
    { value: isDM ? 0 : bonusFor('totalFop'), color: COLORS.bonus, label: 'ボーナス' },
  ];
  const fopInner: RingPart[] = [
    { value: sum.flight.confirmedJalFop, color: COLORS.confirmed, label: '確定' },
    { value: sum.flight.bookedJalFop, color: COLORS.booked, label: '予約' },
    { value: !isDM && mar?.inclusion.jalFop ? marFop : 0, color: COLORS.marriott, label: 'Marriott' },
    { value: isDM ? 0 : bonusFor('jalFop'), color: COLORS.bonus, label: 'ボーナス' },
  ];
  const B = sum.stages.booked;
  const fopNow = isDM ? B.dmFop : B.totalFop;
  const fopTarget = th.totalFop ?? th.jalFop;
  const cntNow = isDM ? B.jalCount : B.count;

  const needBanner = !isStandalone();
  const lastBk = settings.lastBackupAt?.slice(0, 10) ?? null;
  const firstRecord = data.bookings.filter((b) => b.dataset === 'real').map((b) => b.createdAt.slice(0, 10)).sort()[0];
  const backupDue = dataset === 'real' && firstRecord && daysBetween(lastBk ?? firstRecord, today) >= 14;

  return (
    <div className="space-y-4 pb-6">
      {/* ===== 1画面目：① 達成判定リング ===== */}
      <section className="card relative overflow-hidden px-3 pb-2 pt-1" aria-label="達成判定">
        <div className="absolute inset-x-0 top-0 h-12 opacity-70"><SkyScene /></div>
        <div className="relative mt-9 flex items-center justify-between px-2">
          <p className="text-[14px] font-bold text-ink-2 dark:text-ink-3">{year}年の修行対象</p>
          <p className="text-[15px] font-bold text-shu dark:text-shu-2">{goalName(goal, year)}</p>
        </div>
        <div className="relative mt-1 grid grid-cols-2 gap-2">
          <RingBox title="FOP修行" ring={<Ring title="FOP修行" outer={fopOuter} inner={fopInner} outerTarget={fopTarget} innerTarget={th.jalFop}
            center={fmtNum(fopNow)} sub={`/ ${fmtNum(fopTarget)} FOP`} />}
            lines={[[isDM ? 'JAL搭乗FOP' : '総FOP', fopNow, fopTarget], ['JAL内数', isDM ? B.dmFop : B.jalFop, th.jalFop]]} />
          <RingBox title="回数修行" ring={<Ring title="回数修行"
            outer={[{ value: isDM ? sum.flight.confirmedJalCount : sum.flight.confirmedCount, color: COLORS.confirmed, label: '確定' }, { value: isDM ? sum.flight.bookedJalCount : sum.flight.bookedCount, color: COLORS.booked, label: '予約' }]}
            inner={[{ value: sum.flight.confirmedJalCount, color: COLORS.confirmed, label: '確定' }, { value: sum.flight.bookedJalCount, color: COLORS.booked, label: '予約' }]}
            outerTarget={th.count} innerTarget={th.jalCount} center={`${cntNow}回`} sub={`/ ${th.count}回`} />}
            lines={[['搭乗回数', cntNow, th.count], ['JAL内数', B.jalCount, th.jalCount]]} />
        </div>
        {goal === 'none' && <p className="mt-1 text-center text-[14px] text-ink-3">目標なしの年：参考として{tierName('crystal', year)}基準で表示</p>}
        <Legend />
      </section>

      {/* ===== ② 見込み判定 ===== */}
      <section className="card px-4 py-2" aria-label="見込み判定">
        <h2 className="text-[16px] font-bold">見込み判定 <span className="text-[14px] font-normal text-ink-3">（{goal === 'none' ? '到達ステイタス' : goalName(goal, year)}）</span></h2>
        <Outlook label="確定のみ" t={sum.stages.confirmed} sum={sum} />
        <Outlook label="予約込み" t={sum.stages.booked} sum={sum} />
        <Outlook label="＋未確認ボーナス" t={sum.stages.withUnannounced} sum={sum} />
      </section>

      {/* ===== ③ 次回搭乗予定便 ===== */}
      <NextFlight seg={sum.nextFlight} today={today} onOpen={onOpenSegment} onAdd={onAdd} />

      {/* ===== ここから下はスクロール ===== */}
      {sum.needsConfirmation.length > 0 && (
        <section className="card border-2 border-gold p-4">
          <h2 className="text-[16px] font-bold">✈︎ 搭乗しましたか？</h2>
          <p className="text-[14px] text-ink-2 dark:text-ink-3">搭乗日を過ぎた予約があります。状態は自動では変わりません。</p>
          <ul className="mt-2 space-y-2">
            {sum.needsConfirmation.map((s) => (
              <li key={s.id}><button className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl bg-ivory-2 px-3 text-left dark:bg-night-3" onClick={() => onOpenSegment(s)}>
                <span className="num font-bold">{fmtDateWd(s.flightDate)}</span><span className="flex-1">{s.flightNo || '便名未入力'} {s.origin}→{s.destination}</span><span className="text-shu">確定する ›</span>
              </button></li>
            ))}
          </ul>
        </section>
      )}

      {needBanner && (
        <section className="card flex items-start gap-3 border-2 border-amber-300 p-4 dark:border-amber-700">
          <span className="text-[22px]" aria-hidden="true">📲</span>
          <div className="text-[15px]">
            <b>ホーム画面に追加してください</b>
            <p className="text-[14px] text-ink-2 dark:text-ink-3">iPhoneのSafariでは、ホーム画面に追加していないサイトの保存データが削除されることがあります。共有ボタン →「ホーム画面に追加」。</p>
          </div>
        </section>
      )}
      {backupDue && (
        <section className="card flex items-center gap-3 border-2 border-sky-bonus p-4">
          <span className="text-[22px]" aria-hidden="true">💾</span>
          <div className="flex-1 text-[15px]"><b>バックアップしませんか？</b><p className="text-[14px] text-ink-2 dark:text-ink-3">最終バックアップ：{lastBk ? fmtDate(lastBk) : 'まだありません'}（14日以上経過）</p></div>
          <button className="btn-ghost" onClick={goSettings}>開く</button>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <p className="label-sm">現在有効なステイタス</p>
          <p className="mt-1 text-[17px] font-bold">{valid.name}</p>
          <p className="text-[14px] text-ink-3">{valid.validUntil ? `${fmtDate(valid.validUntil)}まで` : '—'}{valid.source === 'manual' ? '（手入力）' : ''}</p>
        </div>
        <div className="card p-4">
          <p className="label-sm">今年の修行対象</p>
          <p className="mt-1 text-[17px] font-bold text-shu dark:text-shu-2">{goalName(goal, year)}</p>
          <p className="text-[14px] text-ink-3">{year}年1/1〜12/31搭乗分</p>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold">FOP内訳</h2>
        <Stat tone="red" label="確定（搭乗）" value={fmtNum(sum.flight.confirmedFop)} />
        <Stat tone="pink" label="予約（搭乗予定）" value={fmtNum(sum.flight.bookedFop)} />
        <Stat label="うちJALグループ便" value={fmtNum(sum.flight.confirmedJalFop + sum.flight.bookedJalFop)} sub={`確定 ${fmtNum(sum.flight.confirmedJalFop)}／予約 ${fmtNum(sum.flight.bookedJalFop)}`} />
        <Stat tone="gold" label="Marriott" value={fmtNum(sum.bonus.marriottConfirmed + sum.bonus.marriottPlanned)} sub={sum.bonus.marriottConfirmed ? '確定' : sum.bonus.marriottPlanned ? '予定' : 'Phase2で登録'} />
        <Stat tone="blue" label="その他ボーナス" value={fmtNum(sum.bonus.bonusConfirmed + sum.bonus.bonusPlanned)} sub={sum.bonus.bonusUnannounced ? `未確認 ${fmtNum(sum.bonus.bonusUnannounced)}は別枠` : 'Phase2で登録'} />
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold">搭乗回数の内訳</h2>
        <Stat tone="red" label="確定" value={`${sum.flight.confirmedCount}回`} sub={`うちJAL ${sum.flight.confirmedJalCount}回`} />
        <Stat tone="pink" label="予約" value={`${sum.flight.bookedCount}回`} sub={`うちJAL ${sum.flight.bookedJalCount}回`} />
      </section>

      <section className="grid grid-cols-3 gap-3">
        <BigTile label="残りFOP" value={goal === 'none' ? '—' : fmtNum(eff.remainingFop)} sub="予約込み" />
        <BigTile label="残り回数" value={goal === 'none' ? '—' : `${eff.remainingCount}`} sub="予約込み" />
        <BigTile label="年末まで" value={`${sum.daysLeft}`} sub="日" />
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-bold">予算と費用</h2>
          <div className="flex rounded-full bg-ivory-2 p-1 dark:bg-night-3" role="group" aria-label="費用の範囲">
            <button className={`min-h-[36px] rounded-full px-3 text-[14px] font-bold ${!withExtra ? 'bg-white shadow dark:bg-night-4' : ''}`} aria-pressed={!withExtra} onClick={() => setWithExtra(false)}>航空券のみ</button>
            <button className={`min-h-[36px] rounded-full px-3 text-[14px] font-bold ${withExtra ? 'bg-white shadow dark:bg-night-4' : ''}`} aria-pressed={withExtra} onClick={() => setWithExtra(true)}>ホテル等込み</button>
          </div>
        </div>
        <Stat label="総予算" value={cfg.budget == null ? '未設定' : fmtYen(cfg.budget)} />
        <Stat label="支払済み" value={fmtYen(sum.costs.paid)} />
        <Stat label="予約済み未払い" value={fmtYen(sum.costs.unpaid)} />
        <Stat label="残り予算" value={eff.remainingBudget == null ? '未設定' : fmtYen(eff.remainingBudget)} />
        <Stat label="年間支出" value={fmtYen(withExtra ? sum.costs.total : sum.costs.fareCost)} sub={sum.costs.feeCost ? `うち取消料・未払戻 ${fmtYen(sum.costs.feeCost)}` : undefined} />
        <div className="perf my-2" />
        <Stat label="平均FOP単価" value={eff.fopUnit == null ? '未算定' : `${eff.fopUnit.toFixed(1)}円`} />
        <Stat label="平均搭乗単価" value={fmtYen(eff.boardingUnit)} />
        <Stat label="これから買う上限FOP単価" value={eff.targetFopUnit == null ? '未算定' : `${eff.targetFopUnit.toFixed(1)}円`} sub="残り予算 ÷ 残りFOP" />
        <Stat label="これから買う上限搭乗単価" value={fmtYen(eff.targetBoardingUnit)} sub="残り予算 ÷ 残り回数" />
      </section>

      <section className="grid grid-cols-3 gap-3">
        {[['🗾', 'スタンプラリー', 'Phase4'], ['⭐', 'LSP', 'Phase4'], ['📊', '統計', 'Phase3']].map(([e, l, p]) => (
          <button key={l} className="card flex min-h-[88px] flex-col items-center justify-center gap-1 p-2" onClick={() => st.toast('info', `${l}は${p}で追加します`)}>
            <span className="text-[26px]" aria-hidden="true">{e}</span><span className="text-[14px] font-bold">{l}</span><span className="text-[14px] text-ink-3">{p}で追加</span>
          </button>
        ))}
      </section>
    </div>
  );
}

function RingBox({ title, ring, lines }: { title: string; ring: React.ReactNode; lines: [string, number, number][] }) {
  return (
    <div className="flex flex-col items-center" aria-label={title}>
      <div className="h-[120px] w-[120px]">{ring}</div>
      <div className="w-full space-y-0.5 px-1">
        {lines.map(([l, v, t]) => (
          <div key={l} className="flex justify-between text-[14px]"><span className="text-ink-2 dark:text-ink-3">{l}</span><span className="num font-bold">{fmtNum(v)}<span className="font-normal text-ink-3">/{fmtNum(t)}</span></span></div>
        ))}
      </div>
    </div>
  );
}

function Legend() {
  const items: [string, string][] = [['確定', 'bg-shu'], ['予約', 'bg-shu-pink'], ['Marriott', 'bg-gold'], ['ボーナス', 'bg-sky-bonus'], ['未達', 'bg-ivory-3 dark:bg-night-4']];
  return (
    <div className="mt-1 flex flex-wrap justify-center gap-x-2.5 text-[14px] text-ink-2 dark:text-ink-3">
      {items.map(([l, c]) => <span key={l} className="flex items-center gap-1"><i className={`h-2.5 w-2.5 rounded-full ${c}`} />{l}</span>)}
      <span className="sr-only">外側の輪は総数、内側の輪はJALグループ便の内数</span>
    </div>
  );
}

function Outlook({ label, t, sum }: { label: string; t: Totals; sum: YearSummary }) {
  const cfg = sum.config;
  const [open, setOpen] = useState(false);
  if (cfg.goal === 'none') {
    const top = highestTier(t, cfg);
    return <Row label={label} ok={!!top} text={top ? tierName(top, sum.year) : '到達なし'} />;
  }
  const th: Threshold = cfg.thresholds[cfg.goal];
  const j = judgeTier(cfg.goal, t, th);
  const short = j.achieved ? (j.fopRoute.achieved ? 'FOPルートで達成' : '回数ルートで達成') : (j.fopRoute.shortfalls[0] ?? j.countRoute.shortfalls[0] ?? '').replace(/が(.+)不足$/, ' あと$1');
  return (
    <div>
      <button className="w-full text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Row label={label} ok={j.achieved} text={short} />
      </button>
      {open && (
        <div className="mb-2 rounded-2xl bg-ivory-2 p-3 text-[14px] dark:bg-night-3">
          <p><b>FOPルート：</b>{routeText(j.fopRoute)}</p>
          <p><b>回数ルート：</b>{routeText(j.countRoute)}</p>
        </div>
      )}
    </div>
  );
}

function Row({ label, ok, text }: { label: string; ok: boolean; text: string }) {
  return (
    <div className="flex min-h-[44px] items-center gap-3 border-b border-ivory-2 py-1 last:border-0 dark:border-night-3">
      <span className={`chip min-w-[52px] justify-center ${ok ? 'bg-shu text-white' : 'bg-ivory-2 text-ink-2 dark:bg-night-3 dark:text-ink-3'}`}>{ok ? '達成' : '未達'}</span>
      <span className="flex-1 whitespace-nowrap text-[15px] font-bold">{label}</span>
      <span className="whitespace-nowrap text-right text-[14px] text-ink-2 dark:text-ink-3">{text}</span>
    </div>
  );
}

function BigTile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card p-3 text-center">
      <p className="label-sm">{label}</p>
      <p className="num text-[24px] font-bold leading-tight">{value}</p>
      <p className="text-[14px] text-ink-3">{sub}</p>
    </div>
  );
}

function NextFlight({ seg, today, onOpen, onAdd }: { seg: Segment | null; today: string; onOpen: (s: Segment) => void; onAdd: () => void }) {
  if (!seg) {
    return (
      <section className="card ticket flex items-center gap-4 p-4" style={{ ['--notch' as string]: '50%' }}>
        <Suitcase className="w-12 flex-none" />
        <div className="flex-1"><p className="font-bold">次の搭乗予定はまだありません</p><p className="text-[14px] text-ink-3">航空券を予約したら登録しましょう</p></div>
        <button className="btn-primary" onClick={onAdd}>＋登録</button>
      </section>
    );
  }
  const days = daysBetween(today, seg.flightDate);
  return (
    <button className="card ticket block w-full overflow-hidden text-left" onClick={() => onOpen(seg)} aria-label="次回搭乗予定便">
      <div className="flex items-center justify-between bg-shu px-4 py-1 text-white">
        <span className="text-[14px] font-bold tracking-widest">BOARDING PASS</span>
        <span className="text-[14px] font-bold">{days === 0 ? '今日！' : `あと${days}日`}</span>
      </div>
      <div className="px-4 pb-2 pt-1">
        <div className="flex items-center justify-between text-[14px] text-ink-2 dark:text-ink-3">
          <span className="num font-bold">{fmtDateWd(seg.flightDate)}</span><span className="font-bold">{seg.flightNo || '便名未入力'}</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div><p className="num text-[30px] font-bold leading-none">{seg.origin}</p><p className="text-[14px] text-ink-3">{airportName(seg.origin)} {seg.departureTime}</p></div>
          <div className="relative flex-1 px-1">
            <div className="border-t-2 border-dashed border-gold" />
            <Plane className="absolute left-1/2 top-1/2 w-14 -translate-x-1/2 -translate-y-1/2" title="" />
          </div>
          <div className="text-right"><p className="num text-[30px] font-bold leading-none">{seg.destination}</p><p className="text-[14px] text-ink-3">{airportName(seg.destination)} {seg.arrivalTime}</p></div>
        </div>
      </div>
      <div className="perf mx-4" />
      <div className="flex items-center justify-between px-4 py-1.5 text-[14px]">
        <span className="chip bg-shu-soft text-shu dark:bg-shu/20 dark:text-shu-pink">{STATUS_LABEL[seg.status]}</span>
        <span>予定 <b className="num text-[18px]">{fmtNum(seg.plannedFop)}</b> FOP</span>
      </div>
    </button>
  );
}

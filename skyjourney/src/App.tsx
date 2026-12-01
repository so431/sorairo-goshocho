import { useState } from 'react';
import { useStore } from './state/store';
import type { Segment } from './domain/types';
import { segOrder } from './domain/calc';
import { goalName } from './domain/defaults';
import { configFor } from './domain/calc';
import { Home, isStandalone } from './screens/Home';
import { Records } from './screens/Records';
import { Settings } from './screens/Settings';
import { BookingForm, type BookingDraft } from './screens/BookingForm';
import { SegmentSheet } from './screens/SegmentSheet';
import { Sheet, Toasts } from './ui/kit';
import { Plane, Tower, Cloud } from './ui/Art';

type Tab = 'home' | 'records' | 'sim' | 'settings';

export default function App() {
  const st = useStore();
  const [tab, setTab] = useState<Tab>('home');
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [seg, setSeg] = useState<Segment | null>(null);
  const [segMode, setSegMode] = useState<'menu' | 'confirm'>('menu');
  const [yearOpen, setYearOpen] = useState(false);

  if (st.fatal) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="card p-6"><p className="text-[18px] font-bold">データベースを開けませんでした</p><p className="mt-2 text-[14px]">{st.fatal}</p>
          <p className="mt-2 text-[14px] text-ink-3">プライベートブラウズでは保存できないことがあります。</p>
          <button className="btn-primary mt-4" onClick={() => location.reload()}>再読み込み</button></div>
      </div>
    );
  }
  if (!st.ready) return <div className="grid h-full place-items-center"><Plane className="anim-float w-32" /></div>;

  const openAdd = () => { setDraft(null); setFormOpen(true); };
  const openEdit = (bookingId: string) => {
    const booking = st.data.bookings.find((b) => b.id === bookingId);
    if (!booking) return;
    setSeg(null);
    setDraft({ booking, segments: st.data.segments.filter((s) => s.bookingId === bookingId).sort(segOrder) });
    setFormOpen(true);
  };
  const openSeg = (s: Segment, mode: 'menu' | 'confirm' = 'menu') => { setSegMode(mode); setSeg(s); };
  const cfg = configFor(st.data, st.year, st.dataset);
  const isDemo = st.dataset === 'demo';
  const showOnboarding = !st.settings.onboardedAt;

  return (
    <div className="mx-auto flex h-full max-w-[560px] flex-col">
      <header className="flex-none bg-gradient-to-b from-shu to-[#9E2026] px-4 pb-3 pt-[calc(env(safe-area-inset-top)+8px)] text-white">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold leading-tight text-gold-2">SKY JOURNEY</p>
            <h1 className="truncate text-[18px] font-bold leading-tight">JAL そらたび修行ノート</h1>
          </div>
          <button className="flex min-h-[44px] items-center gap-1 rounded-full bg-white/15 px-4 text-[16px] font-bold ring-1 ring-white/30" onClick={() => setYearOpen(true)} aria-label="年度を切り替え">
            {isDemo ? 'デモ年度' : `${st.year}年`} <span aria-hidden="true">▾</span>
          </button>
        </div>
        {isDemo && <p className="mt-2 rounded-xl bg-amber-200 px-3 py-1 text-[14px] font-bold text-amber-900">デモ年度を表示中（実データとは別）</p>}
      </header>

      <main className="flex-1 overflow-y-auto px-4 pt-4">
        {tab === 'home' && <Home onOpenSegment={(s) => openSeg(s)} onAdd={openAdd} goSettings={() => setTab('settings')} />}
        {tab === 'records' && <Records onOpenSegment={(s) => openSeg(s)} onConfirm={(s) => openSeg(s, 'confirm')} onEditBooking={openEdit} onAdd={openAdd} />}
        {tab === 'sim' && <SimPlaceholder />}
        {tab === 'settings' && <Settings />}
      </main>

      <nav className="relative flex-none border-t border-ivory-3 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-night-4 dark:bg-night-2/95" aria-label="メニュー">
        <div className="grid grid-cols-5 items-end">
          <NavBtn label="ホーム" icon="⌂" active={tab === 'home'} onClick={() => setTab('home')} />
          <NavBtn label="搭乗記録" icon="✈︎" active={tab === 'records'} onClick={() => setTab('records')} />
          <div className="flex justify-center">
            <button className="-mt-7 mb-1 grid h-[68px] w-[68px] place-items-center rounded-full bg-shu text-[36px] font-bold leading-none text-white shadow-[0_6px_18px_rgba(184,40,46,.45)] ring-4 ring-ivory dark:ring-night" onClick={openAdd} aria-label="航空券を登録">＋</button>
          </div>
          <NavBtn label="試算" icon="◔" active={tab === 'sim'} onClick={() => setTab('sim')} />
          <NavBtn label="設定" icon="⚙︎" active={tab === 'settings'} onClick={() => setTab('settings')} />
        </div>
      </nav>

      <BookingForm open={formOpen} onClose={() => setFormOpen(false)} initial={draft} />
      <SegmentSheet seg={seg} initialMode={segMode} onClose={() => setSeg(null)} onEditBooking={openEdit} />

      <Sheet open={yearOpen} onClose={() => setYearOpen(false)} title="年度を切り替え">
        <ul className="space-y-2">
          {st.years.map((y) => {
            const c = configFor(st.data, y, 'real');
            return (
              <li key={y}><button className={`card flex min-h-[56px] w-full items-center justify-between px-4 text-left ${!isDemo && y === st.year ? 'ring-2 ring-shu' : ''}`}
                onClick={async () => { await st.updateSettings({ selectedYear: y, selectedDataset: 'real' }, '表示'); setYearOpen(false); }}>
                <b className="text-[17px]">{y}年</b><span className="text-[14px] text-ink-2 dark:text-ink-3">{goalName(c.goal, y)}</span>
              </button></li>
            );
          })}
          {(st.data.yearConfigs.some((c) => c.dataset === 'demo')) && (
            <li><button className={`card flex min-h-[56px] w-full items-center justify-between px-4 text-left ${isDemo ? 'ring-2 ring-shu' : ''}`}
              onClick={async () => { await st.updateSettings({ selectedDataset: 'demo', selectedYear: 2027 }, '表示'); setYearOpen(false); }}>
              <b className="text-[17px]">デモ年度</b><span className="text-[14px] text-ink-3">サンプル（削除可）</span>
            </button></li>
          )}
        </ul>
        <button className="btn-line mt-3 w-full" onClick={() => { setYearOpen(false); setTab('settings'); }}>年度の追加・目標の設定は「設定」へ</button>
        <p className="mt-2 text-[14px] text-ink-3">現在の表示：{isDemo ? 'デモ年度' : `${st.year}年`}・目標 {goalName(cfg.goal, st.year)}</p>
      </Sheet>

      <Sheet open={showOnboarding} onClose={() => st.updateSettings({ onboardedAt: new Date().toISOString() }, '表示')} title="ようこそ"
        footer={<button className="btn-primary w-full" onClick={() => st.updateSettings({ onboardedAt: new Date().toISOString() }, '表示')}>はじめる</button>}>
        <div className="flex items-end justify-center gap-3 py-2"><Tower className="w-8" /><Plane className="anim-float w-36" /><Cloud className="w-14 text-white dark:text-night-3" /></div>
        <p className="text-[16px] font-bold">JALのFOP修行・回数修行を、1枚の手帳に。</p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px]">
          <li>航空券を予約したら、中央の＋から登録</li>
          <li>搭乗後、記録カードの「確定」で実際の積算FOPを入力</li>
          <li>ホームのリングと見込み判定で、目標までの距離を確認</li>
        </ol>
        {!isStandalone() && (
          <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-[15px] dark:border-amber-700 dark:bg-amber-900/30">
            <b>まず「ホーム画面に追加」を</b>
            <p className="text-[14px]">Safariの共有ボタン（□↑）→「ホーム画面に追加」。追加しないと、iPhoneがしばらく使わないサイトの保存データを削除することがあります。</p>
          </div>
        )}
        <p className="mt-4 text-[14px] text-ink-3">非公式の個人アプリです。日本航空株式会社とは関係ありません。記録は空の状態から始まります（サンプルは設定の「デモ年度」で試せます）。</p>
      </Sheet>

      <Toasts />
    </div>
  );
}

function NavBtn({ label, icon, active, onClick }: { label: string; icon: string; active: boolean; onClick: () => void }) {
  return (
    <button className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[14px] font-bold ${active ? 'text-shu dark:text-shu-2' : 'text-ink-2 dark:text-ink-3'}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      <span className="text-[22px] leading-none" aria-hidden="true">{icon}</span>{label}
    </button>
  );
}

function SimPlaceholder() {
  return (
    <div className="card mt-4 flex flex-col items-center gap-3 p-8 text-center">
      <Tower className="w-12" />
      <p className="text-[17px] font-bold">修行シミュレーターはPhase3で追加します</p>
      <p className="text-[14px] text-ink-3">目標・予算・想定単価・Marriott資格を変えて、FOP修行と回数修行のどちらが安いかを比べられるようにします。試算データは実績とは別に保存します。</p>
    </div>
  );
}

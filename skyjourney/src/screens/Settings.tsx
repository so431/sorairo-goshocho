import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import type { Goal, StatusTier, YearConfig } from '../domain/types';
import { SCHEMA_VERSION } from '../domain/types';
import { configFor, fingerprint } from '../domain/calc';
import { defaultYearConfig, goalName, INITIAL_YEAR, REFERENCE_URLS, RULES_CHECKED_AT, TIERS, tierName } from '../domain/defaults';
import { fmtDate, fmtNum, todayLocal } from '../domain/util';
import { NumberInput, Unverified } from '../ui/kit';
import { isStandalone } from './Home';

export function Settings() {
  const st = useStore();
  const { data, settings, year, dataset, persist } = st;
  const base = configFor(data, year, dataset);
  const [cfg, setCfg] = useState<YearConfig>(base);
  const fileRef = useRef<HTMLInputElement>(null);
  const [snapCount, setSnapCount] = useState(0);

  useEffect(() => { setCfg(configFor(data, year, dataset)); }, [data, year, dataset]);
  useEffect(() => { st.repo.listSnapshots().then((s) => setSnapCount(s.length)).catch(() => setSnapCount(0)); }, [st.repo, data]);

  const dirty = JSON.stringify(cfg) !== JSON.stringify(base);
  const setTh = (tier: StatusTier, k: keyof YearConfig['thresholds'][StatusTier], v: number | null) =>
    setCfg({ ...cfg, thresholds: { ...cfg.thresholds, [tier]: { ...cfg.thresholds[tier], [k]: v } } });

  const doBackup = async () => {
    try {
      const file = await st.repo.exportBackup();
      const json = JSON.stringify(file, null, 2);
      const name = `sora-tabi-shugyo-${todayLocal().replace(/-/g, '')}.json`;
      const f = new File([json], name, { type: 'application/json' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], title: 'そらたび修行ノート バックアップ' });
      } else {
        const url = URL.createObjectURL(f);
        const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      const fp = fingerprint(file.tables, 'real', st.today);
      await st.updateSettings({ lastBackupAt: new Date().toISOString() }, '表示');
      st.toast('ok', `バックアップを書き出しました（区間${fp.counts.segments}件・予約${fp.counts.bookings}件）`);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // 共有シートを閉じただけ
      st.toast('err', `バックアップに失敗しました：${e instanceof Error ? e.message : e}`, () => void doBackup());
    }
  };

  const doRestore = async (file: File) => {
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()); } catch { st.toast('err', 'JSONとして読み込めませんでした'); return; }
    if (!confirm('今のデータをバックアップの内容で置き換えます。よろしいですか？\n（置き換え前の状態は内部スナップショットに保存されます）')) return;
    await st.run('復元', () => st.repo.restoreBackup(parsed));
  };

  const doClearAll = async () => {
    if (!confirm('すべての記録と設定を削除します。よろしいですか？')) return;
    if (!confirm('元に戻せません。バックアップは済んでいますか？')) return;
    await st.run('全データの削除', async () => { await st.repo.clearAll(); await st.repo.saveYearConfig(defaultYearConfig(INITIAL_YEAR, 'real')); });
  };

  const unverified = Object.entries(cfg.flags).filter(([, f]) => f.unverified);
  const hasDemo = data.yearConfigs.some((c) => c.dataset === 'demo') || data.segments.some((s) => s.dataset === 'demo');

  return (
    <div className="space-y-4 pb-8">
      <section className="card border-2 border-gold p-4">
        <h2 className="text-[16px] font-bold">非公式アプリです</h2>
        <p className="mt-1 text-[14px] text-ink-2 dark:text-ink-3">「JAL そらたび修行ノート」は個人が作った非公式の記録アプリで、日本航空株式会社とは関係ありません。FOP・ステイタスの正式な判定は、必ずJALマイレージバンクの表示と公式サイトで確認してください。</p>
      </section>

      {/* ---- 年度と目標 ---- */}
      <section className="card space-y-3 p-4">
        <h2 className="text-[16px] font-bold">{dataset === 'demo' ? 'デモ年度' : `${year}年度`}の目標と基準値</h2>
        {dataset === 'real' && <button className="btn-line w-full" onClick={() => st.addYear(Math.max(...st.years) + 1)}>＋{Math.max(...st.years) + 1}年度を追加（過去の年度はそのまま残ります）</button>}
        <label className="field">目標ステイタス
          <select className="input" value={cfg.goal} onChange={(e) => setCfg({ ...cfg, goal: e.target.value as Goal })}>
            {[...TIERS, 'none' as const].map((g) => <option key={g} value={g}>{goalName(g, year)}</option>)}
          </select>
        </label>
        <label className="field">年間予算（航空券＋その他費用）<NumberInput value={cfg.budget} onChange={(v) => setCfg({ ...cfg, budget: v })} suffix="円" placeholder="未設定" ariaLabel="年間予算" /></label>
        <label className="field">
          <span className="flex items-center gap-2">回数ルートの最低FOPの判定対象 {cfg.flags.countRouteMinFopBasis?.unverified && <Unverified note={cfg.flags.countRouteMinFopBasis.note} />}</span>
          <select className="input" value={cfg.countRouteMinFopBasis} onChange={(e) => setCfg({ ...cfg, countRouteMinFopBasis: e.target.value as 'total' | 'jal' })}>
            <option value="total">総FOP</option><option value="jal">JALグループ便FOP</option>
          </select>
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-3 rounded-2xl bg-ivory-2 px-3 text-[15px] font-bold dark:bg-night-3">
          ダイヤモンドメタルにMarriott・ボーナスFOPを含める
          <input type="checkbox" className="h-6 w-6 accent-[#B8282E]" checked={cfg.diamondMetalIncludesBonus} onChange={(e) => setCfg({ ...cfg, diamondMetalIncludesBonus: e.target.checked })} />
        </label>

        <details className="rounded-2xl border-2 border-ivory-3 p-3 dark:border-night-4">
          <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 font-bold">ステイタス基準値を編集 {cfg.flags.thresholds?.unverified && <Unverified note={cfg.flags.thresholds.note} />}</summary>
          <p className="mb-2 text-[14px] text-ink-3">{cfg.flags.thresholds?.note}</p>
          {TIERS.map((t) => {
            const th = cfg.thresholds[t];
            return (
              <div key={t} className="mb-3 rounded-2xl bg-ivory-2 p-3 dark:bg-night-3">
                <p className="mb-2 font-bold">{tierName(t, year)}</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="field">総FOP{t === 'diamondMetal' && '（基準なし＝空欄）'}<NumberInput value={th.totalFop} onChange={(v) => setTh(t, 'totalFop', v)} placeholder="基準なし" /></label>
                  <label className="field">{t === 'diamondMetal' ? 'JAL搭乗FOP' : 'うちJALグループFOP'}<NumberInput value={th.jalFop} onChange={(v) => setTh(t, 'jalFop', v ?? 0)} /></label>
                  <label className="field">搭乗回数<NumberInput value={th.count} onChange={(v) => setTh(t, 'count', v ?? 0)} /></label>
                  <label className="field">うちJALグループ回数<NumberInput value={th.jalCount} onChange={(v) => setTh(t, 'jalCount', v ?? 0)} /></label>
                  <label className="field col-span-2">回数ルートの最低FOP<NumberInput value={th.countRouteMinFop} onChange={(v) => setTh(t, 'countRouteMinFop', v ?? 0)} /></label>
                </div>
              </div>
            );
          })}
          <label className="flex min-h-[48px] items-center gap-3 text-[15px] font-bold">
            <input type="checkbox" className="h-6 w-6 accent-[#B8282E]" checked={!cfg.flags.thresholds?.unverified}
              onChange={(e) => setCfg({ ...cfg, flags: { ...cfg.flags, thresholds: { note: e.target.checked ? `公式サイトで確認済み（${todayLocal()}）` : '未確認', unverified: !e.target.checked } } })} />
            この年度の基準値を公式サイトで確認した
          </label>
        </details>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" disabled={!dirty} onClick={() => setCfg(base)}>元に戻す</button>
          <button className="btn-primary flex-[2]" disabled={!dirty} onClick={() => st.saveYearConfig(cfg)}>設定を保存</button>
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-[16px] font-bold">現在有効なステイタス（アプリ導入前の分）</h2>
        <p className="text-[14px] text-ink-3">アプリに記録のない年に獲得したステイタスを手入力できます。ステイタスの有効期限は「達成年の翌々年3月末」です。</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="field">ステイタス
            <select className="input" value={settings.manualStatus.tier} onChange={(e) => st.updateSettings({ manualStatus: { ...settings.manualStatus, tier: e.target.value as StatusTier | 'none' } })}>
              <option value="none">なし</option>{TIERS.map((t) => <option key={t} value={t}>{tierName(t, Number(st.today.slice(0, 4)))}</option>)}
            </select>
          </label>
          <label className="field">有効期限<input className="input" type="date" value={settings.manualStatus.validUntil ?? ''} onChange={(e) => st.updateSettings({ manualStatus: { ...settings.manualStatus, validUntil: e.target.value || null } })} /></label>
        </div>
        <label className="field">ホーム空港（IATA）<input className="input uppercase" value={settings.homeAirport} maxLength={3}
          onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); if (v.length === 3) st.updateSettings({ homeAirport: v }); }} /></label>
      </section>

      {/* ---- 保存 ---- */}
      <section className="card space-y-2 p-4">
        <h2 className="text-[16px] font-bold">データの保存</h2>
        <Line label="永続保存（navigator.storage.persist）" value={!persist.supported ? 'この端末では非対応' : persist.persisted ? '✓ 許可されています' : '× 許可されていません'} warn={persist.supported && !persist.persisted} />
        <Line label="ホーム画面から起動" value={isStandalone() ? '✓ はい' : '× いいえ（データ消去のおそれ）'} warn={!isStandalone()} />
        <Line label="最終バックアップ" value={settings.lastBackupAt ? fmtDate(settings.lastBackupAt.slice(0, 10)) : 'まだありません'} />
        <Line label="内部スナップショット" value={`${snapCount}件（移行・復元・全削除の直前に自動作成）`} />
        <Line label="データの版（schemaVersion）" value={`v${SCHEMA_VERSION}`} />
        <div className="flex flex-wrap gap-2 pt-2">
          <button className="btn-primary" onClick={doBackup}>JSONでバックアップ</button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}>JSONから復元</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void doRestore(f); e.target.value = ''; }} />
        </div>
        <p className="text-[14px] text-ink-3">記録はこのiPhoneの中（IndexedDB）にだけ保存されます。2週間に1回はバックアップを書き出して、iCloud Driveなどに保存してください。</p>
      </section>

      {/* ---- デモ年度 ---- */}
      <section className="card space-y-2 p-4">
        <h2 className="text-[16px] font-bold">デモ年度</h2>
        <p className="text-[14px] text-ink-3">操作を試すためのサンプルです。実データとは完全に分かれていて、集計にも入りません。</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => st.createDemo()}>{hasDemo ? 'デモ年度を作り直す' : 'デモ年度を作る'}</button>
          {hasDemo && <button className="btn-danger" onClick={() => st.deleteDemo()}>デモ年度を削除</button>}
        </div>
      </section>

      {/* ---- 制度 ---- */}
      <section className="card space-y-2 p-4">
        <h2 className="text-[16px] font-bold">制度の参照</h2>
        <p className="text-[14px]">制度の最終確認日：<b>{fmtDate(RULES_CHECKED_AT)}</b></p>
        <ul className="space-y-1">
          {REFERENCE_URLS.map((r) => (
            <li key={r.url}><a className="flex min-h-[44px] flex-col justify-center break-all text-[14px] text-sky-700 underline dark:text-sky-300" href={r.url} target="_blank" rel="noopener noreferrer">{r.label}<span className="text-ink-3">{r.url}</span></a></li>
          ))}
        </ul>
        <h3 className="pt-2 text-[15px] font-bold">未確認の設定値（{year}年度）</h3>
        {unverified.length === 0 ? <p className="text-[14px] text-ink-3">ありません</p> : (
          <ul className="space-y-2">
            {unverified.map(([k, f]) => <li key={k} className="flex gap-2 text-[14px]"><Unverified /><span>{f.note}</span></li>)}
          </ul>
        )}
        <p className="text-[14px] text-ink-3">2027年1月1日搭乗分から「JGCプレミア」は「JMBプレミア」に名称変更（2026年以前の年度は「JGCプレミア」と表示）。</p>
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="text-[16px] font-bold">このアプリについて</h2>
        <Line label="バージョン" value="0.1.0（Phase1）" />
        <Line label="記録件数（実データ）" value={`予約${data.bookings.filter((b) => b.dataset === 'real').length}件・区間${data.segments.filter((s) => s.dataset === 'real').length}件`} />
        <Line label="年度" value={st.years.map((y) => `${y}`).join('・')} />
        <button className="btn-danger mt-2 w-full" onClick={doClearAll}>すべてのデータを削除</button>
        <p className="text-[14px] text-ink-3">年度の追加やアプリの更新で、過去の年度のデータが消えることはありません。FOP合計 {fmtNum(fingerprint(data, 'real', st.today).fop)}（全年度・見込み込み）</p>
      </section>
    </div>
  );
}

function Line({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3 border-b border-ivory-2 py-1 text-[15px] last:border-0 dark:border-night-3">
      <span className="text-ink-2 dark:text-ink-3">{label}</span>
      <b className={`text-right ${warn ? 'text-shu dark:text-shu-2' : ''}`}>{value}</b>
    </div>
  );
}

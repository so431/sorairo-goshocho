import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AllData, AppSettings, Booking, Dataset, Segment, YearConfig } from '../domain/types';
import type { InitResult, Repository } from '../data/repository';
import { defaultSettings, defaultYearConfig, INITIAL_YEAR } from '../domain/defaults';
import { todayLocal, yearOf } from '../domain/util';
import { buildDemo } from '../data/demo';

export interface Toast { id: number; kind: 'ok' | 'err' | 'info'; msg: string; retry?: () => void }

export interface PersistInfo { supported: boolean; persisted: boolean | null; checkedAt: string | null }

interface Store {
  ready: boolean;
  fatal: string | null;
  data: AllData;
  settings: AppSettings;
  init: InitResult | null;
  persist: PersistInfo;
  today: string;
  dataset: Dataset;
  year: number;
  years: number[];
  toasts: Toast[];
  toast(kind: Toast['kind'], msg: string, retry?: () => void): void;
  dismissToast(id: number): void;
  /** 保存操作を実行し、成功・失敗を正確にトーストで知らせる（失敗時は再試行ボタン付き） */
  run(label: string, fn: () => Promise<void>, opts?: { quiet?: boolean }): Promise<boolean>;
  saveBooking(b: Booking, segs: Segment[]): Promise<boolean>;
  saveSegments(segs: Segment[], label?: string): Promise<boolean>;
  updateSettings(patch: Partial<AppSettings>, label?: string): Promise<boolean>;
  saveYearConfig(c: YearConfig): Promise<boolean>;
  addYear(year: number): Promise<boolean>;
  createDemo(): Promise<boolean>;
  deleteDemo(): Promise<boolean>;
  repo: Repository;
  reload(): Promise<void>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider がありません');
  return s;
};

const EMPTY: AllData = { bookings: [], segments: [], bonuses: [], marriott: [], yearConfigs: [], extraCosts: [], lsp: [] };

export function StoreProvider({ repo, children }: { repo: Repository; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [data, setData] = useState<AllData>(EMPTY);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings());
  const [init, setInit] = useState<InitResult | null>(null);
  const [persist, setPersist] = useState<PersistInfo>({ supported: false, persisted: null, checkedAt: null });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const tid = useRef(0);
  const today = todayLocal();

  const toast = useCallback((kind: Toast['kind'], msg: string, retry?: () => void) => {
    const id = ++tid.current;
    setToasts((t) => [...t.slice(-2), { id, kind, msg, retry }]);
    if (kind !== 'err') setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const reload = useCallback(async () => {
    const [d, s] = await Promise.all([repo.loadAll(), repo.getSettings()]);
    setData(d); setSettings(s);
  }, [repo]);

  useEffect(() => {
    (async () => {
      try {
        const r = await repo.init();
        setInit(r);
        // 初期年度の設定を必ず用意（既存の年度は上書きしない）
        const d = await repo.loadAll();
        if (!d.yearConfigs.some((c) => c.dataset === 'real' && c.year === INITIAL_YEAR)) {
          await repo.saveYearConfig(defaultYearConfig(INITIAL_YEAR, 'real'));
        }
        await reload();
        setReady(true);
      } catch (e) {
        setFatal(e instanceof Error ? e.message : String(e));
      }
      // 永続保存を要求し、結果を設定画面に表示する
      try {
        if (navigator.storage?.persist) {
          const already = await navigator.storage.persisted();
          const persisted = already || (await navigator.storage.persist());
          setPersist({ supported: true, persisted, checkedAt: new Date().toISOString() });
        } else setPersist({ supported: false, persisted: null, checkedAt: new Date().toISOString() });
      } catch { setPersist({ supported: false, persisted: null, checkedAt: new Date().toISOString() }); }
    })();
  }, [repo, reload]);

  const run = useCallback(async (label: string, fn: () => Promise<void>, opts?: { quiet?: boolean }) => {
    try {
      await fn();
      await reload();
      if (!opts?.quiet) toast('ok', `${label}を保存しました`);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast('err', `${label}に失敗しました：${msg}`, () => { void run(label, fn, opts); });
      return false;
    }
  }, [reload, toast]);

  const dataset = settings.selectedDataset;
  const year = settings.selectedYear;

  const years = useMemo(() => {
    const ys = new Set<number>([INITIAL_YEAR]);
    data.yearConfigs.filter((c) => c.dataset === dataset).forEach((c) => ys.add(c.year));
    data.segments.filter((s) => s.dataset === dataset).forEach((s) => ys.add(yearOf(s.flightDate)));
    return [...ys].sort((a, b) => a - b);
  }, [data, dataset]);

  const saveBooking = useCallback((b: Booking, segs: Segment[]) => run('予約', async () => {
    await repo.saveBooking(b, segs);
    // 搭乗日の年度に設定がなければ作る（過去データを消さず、追加だけ）
    const cur = await repo.loadAll();
    for (const y of new Set(segs.map((s) => yearOf(s.flightDate)))) {
      if (!cur.yearConfigs.some((c) => c.dataset === b.dataset && c.year === y)) await repo.saveYearConfig(defaultYearConfig(y, b.dataset));
    }
    const s = await repo.getSettings();
    const routes = [...segs.map((x) => `${x.origin}-${x.destination}`), ...s.recentRoutes];
    await repo.saveSettings({ ...s, recentRoutes: [...new Set(routes)].slice(0, 8) });
  }), [repo, run]);

  const saveSegments = useCallback((segs: Segment[], label = '記録') => run(label, () => repo.saveSegments(segs)), [repo, run]);

  const updateSettings = useCallback((patch: Partial<AppSettings>, label = '設定') =>
    run(label, async () => { const s = await repo.getSettings(); await repo.saveSettings({ ...s, ...patch }); }, { quiet: label === '表示' }), [repo, run]);

  const saveYearConfig = useCallback((c: YearConfig) => run(`${c.year}年度の設定`, () => repo.saveYearConfig(c)), [repo, run]);

  const addYear = useCallback((y: number) => run(`${y}年度の追加`, async () => {
    const cur = await repo.loadAll();
    if (cur.yearConfigs.some((c) => c.dataset === 'real' && c.year === y)) throw new Error('その年度は既にあります');
    // 直近の年度の基準値・目標を引き継ぐ（未確認フラグもそのまま）
    const prev = cur.yearConfigs.filter((c) => c.dataset === 'real' && c.year < y).sort((a, b) => b.year - a.year)[0];
    const base = defaultYearConfig(y, 'real');
    const cfg: YearConfig = prev ? {
      ...base, goal: prev.goal, thresholds: structuredClone(prev.thresholds), countRouteMinFopBasis: prev.countRouteMinFopBasis,
      diamondMetalIncludesBonus: prev.diamondMetalIncludesBonus, fopRules: { ...prev.fopRules }, marriottTable: { ...prev.marriottTable },
      flags: { ...structuredClone(prev.flags), thresholds: { unverified: true, note: `${prev.year}年度の基準値をコピーしました。${y}年度の公式条件で確認してください。` } },
    } : base;
    await repo.saveYearConfig(cfg);
    const s = await repo.getSettings();
    await repo.saveSettings({ ...s, selectedYear: y, selectedDataset: 'real' });
  }), [repo, run]);

  const createDemo = useCallback(() => run('デモ年度', async () => {
    await repo.deleteDataset('demo');
    const demo = buildDemo(INITIAL_YEAR);
    await repo.saveYearConfig(demo.config);
    for (const it of demo.items) await repo.saveBooking(it.booking, it.segments);
    const s = await repo.getSettings();
    await repo.saveSettings({ ...s, selectedDataset: 'demo', selectedYear: INITIAL_YEAR });
  }), [repo, run]);

  const deleteDemo = useCallback(() => run('デモ年度の削除', async () => {
    await repo.deleteDataset('demo');
    const s = await repo.getSettings();
    await repo.saveSettings({ ...s, selectedDataset: 'real', selectedYear: s.selectedDataset === 'demo' ? INITIAL_YEAR : s.selectedYear });
  }), [repo, run]);

  const value: Store = {
    ready, fatal, data, settings, init, persist, today, dataset, year, years, toasts, toast, dismissToast, run,
    saveBooking, saveSegments, updateSettings, saveYearConfig, addYear, createDemo, deleteDemo, repo, reload,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

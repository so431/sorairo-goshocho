import { useEffect, type ReactNode } from 'react';
import { useStore } from '../state/store';

/** 下からせり上がるボトムシート */
export function Sheet({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-night/40" onClick={onClose} />
      <div className="anim-sheet absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] max-w-[560px] flex-col rounded-t-[28px] bg-ivory dark:bg-night-2">
        <div className="mx-auto mt-2 h-1.5 w-12 flex-none rounded-full bg-ivory-3 dark:bg-night-4" />
        <div className="flex flex-none items-center gap-2 px-5 pb-2 pt-2">
          <h2 className="flex-1 text-[18px] font-bold">{title}</h2>
          <button className="grid h-11 w-11 place-items-center rounded-full bg-ivory-2 text-[22px] dark:bg-night-3" onClick={onClose} aria-label="閉じる">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="flex-none border-t border-ivory-3 px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 dark:border-night-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div key={t.id} role={t.kind === 'err' ? 'alert' : 'status'}
          className={`anim-fade pointer-events-auto flex w-full max-w-[480px] items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-bold shadow-card ${
            t.kind === 'err' ? 'bg-shu text-white' : 'bg-night text-ivory dark:bg-ivory dark:text-night'}`}>
          <span aria-hidden="true">{t.kind === 'err' ? '⚠️' : t.kind === 'ok' ? '✓' : 'ℹ︎'}</span>
          <span className="flex-1">{t.msg}</span>
          {t.retry && <button className="min-h-[44px] rounded-full bg-white px-4 text-shu" onClick={() => { dismissToast(t.id); t.retry?.(); }}>再試行</button>}
          {t.kind === 'err' && <button className="h-11 w-11 text-[20px]" aria-label="閉じる" onClick={() => dismissToast(t.id)}>×</button>}
        </div>
      ))}
    </div>
  );
}

export function Unverified({ note }: { note?: string }) {
  return <span className="unverified" title={note}>未確認</span>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'red' | 'pink' | 'gold' | 'blue' | 'gray' }) {
  const dot = tone ? { red: 'bg-shu', pink: 'bg-shu-pink', gold: 'bg-gold', blue: 'bg-sky-bonus', gray: 'bg-ivory-3' }[tone] : '';
  return (
    <div className="flex min-h-[44px] items-baseline justify-between gap-2 py-1.5">
      <span className="flex items-center gap-2 text-[15px] text-ink-2 dark:text-ink-3">{dot && <i className={`inline-block h-2.5 w-2.5 rounded-full ${dot}`} />}{label}</span>
      <span className="text-right"><b className="num text-[18px]">{value}</b>{sub && <span className="block text-[14px] text-ink-3">{sub}</span>}</span>
    </div>
  );
}

export function NumberInput({ value, onChange, placeholder, min = 0, ariaLabel, suffix }: {
  value: number | null; onChange: (v: number | null) => void; placeholder?: string; min?: number; ariaLabel?: string; suffix?: string;
}) {
  return (
    <div className="relative">
      <input className="input num pr-10" inputMode="numeric" type="text" aria-label={ariaLabel} placeholder={placeholder}
        value={value == null ? '' : value.toLocaleString('ja-JP')}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d]/g, '');
          if (raw === '') return onChange(null);
          onChange(Math.max(min, Number(raw)));
        }} />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] font-bold text-ink-3">{suffix}</span>}
    </div>
  );
}

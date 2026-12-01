/**
 * 達成判定リング。外側＝総数、内側＝JALグループ便の内数。
 * 色：赤＝確定、ピンク＝予約、ゴールド＝Marriott、ブルー＝その他ボーナス、グレー＝未達
 */
export interface RingPart { value: number; color: string; label: string }

function Arc({ r, parts, target, width }: { r: number; parts: RingPart[]; target: number; width: number }) {
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <g transform="rotate(-90 60 60)">
      <circle cx="60" cy="60" r={r} fill="none" className="stroke-ivory-3 dark:stroke-night-4" strokeWidth={width} />
      {parts.map((p, i) => {
        const frac = target > 0 ? Math.max(0, Math.min(1 - offset, p.value / target)) : 0;
        const el = frac > 0 ? (
          <circle key={i} cx="60" cy="60" r={r} fill="none" stroke={p.color} strokeWidth={width}
            strokeDasharray={`${(C * frac).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={(-C * offset).toFixed(2)} strokeLinecap="butt" />
        ) : null;
        offset += frac;
        return el;
      })}
    </g>
  );
}

export function Ring({ title, outer, inner, outerTarget, innerTarget, center, sub }: {
  title: string; outer: RingPart[]; inner: RingPart[]; outerTarget: number; innerTarget: number; center: string; sub: string;
}) {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full" role="img" aria-label={`${title} ${center} ${sub}`}>
      <Arc r={52} parts={outer} target={outerTarget} width={10} />
      <Arc r={39} parts={inner} target={innerTarget} width={7} />
      <text x="60" y="44" textAnchor="middle" className="fill-ink-2 font-bold dark:fill-ink-3" fontSize="10.5">{title}</text>
      <text x="60" y="65" textAnchor="middle" className="fill-ink font-bold dark:fill-ivory" fontSize="19">{center}</text>
      <text x="60" y="80" textAnchor="middle" className="fill-ink-2 dark:fill-ink-3" fontSize="10">{sub}</text>
    </svg>
  );
}

export const COLORS = { confirmed: '#B8282E', booked: '#EE9CA7', marriott: '#C9A96E', bonus: '#6FA8DC' };

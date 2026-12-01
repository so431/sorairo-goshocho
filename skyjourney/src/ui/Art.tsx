/**
 * 手描き風のオリジナルSVG。航空会社のロゴ・鶴丸は使わない。
 * 飛行機はA350の特徴（丸い機首・目の周りの黒いマスク・反り上がった翼端）を、丸く可愛くデフォルメ。
 */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { title?: string };

export function Plane({ title = '飛行機', ...p }: P) {
  return (
    <svg viewBox="0 0 120 52" role="img" aria-label={title} {...p}>
      {/* 奥の主翼 */}
      <path d="M58 24 L74 10 Q77 8 79 10 L72 26 Z" fill="#E8E1D2" stroke="#2E2A33" strokeWidth="1.6" strokeLinejoin="round" />
      {/* 胴体 */}
      <path d="M10 30 Q8 20 22 19 L92 18 Q112 18 114 28 Q112 37 92 37 L24 37 Q11 37 10 30 Z" fill="#FFFDF8" stroke="#2E2A33" strokeWidth="1.8" />
      {/* 尾翼 */}
      <path d="M14 21 L6 4 Q5 2 8 2 L14 2 Q16 2 18 5 L30 20 Z" fill="#B8282E" stroke="#2E2A33" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="13" cy="10" r="3.2" fill="#E3CF9F" />
      <path d="M8 26 L2 22 L4 27 Z" fill="#B8282E" stroke="#2E2A33" strokeWidth="1.2" />
      {/* 機首のマスク（A350らしさ） */}
      <path d="M100 20 Q109 21 112 26 L104 27 Q101 24 100 20 Z" fill="#2E2A33" />
      {/* 窓 */}
      <g fill="#6FA8DC">
        {[30, 38, 46, 54, 62, 70, 78, 86].map((x) => <circle key={x} cx={x} cy="25" r="2" />)}
      </g>
      {/* 赤いライン */}
      <path d="M22 31 L96 31" stroke="#B8282E" strokeWidth="2" strokeLinecap="round" />
      {/* 手前の主翼と反り上がった翼端 */}
      <path d="M52 32 L70 48 Q72 50 75 49 L77 47 L66 32 Z" fill="#F4EEDF" stroke="#2E2A33" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M75 49 Q80 46 79 41" fill="none" stroke="#2E2A33" strokeWidth="1.6" strokeLinecap="round" />
      {/* エンジン */}
      <rect x="60" y="38" width="13" height="7" rx="3.5" fill="#C9A96E" stroke="#2E2A33" strokeWidth="1.4" />
      {/* ほっぺ */}
      <circle cx="104" cy="31" r="2.2" fill="#EE9CA7" opacity=".8" />
    </svg>
  );
}

export function Cloud({ ...p }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 80 34" aria-hidden="true" {...p}>
      <path d="M12 30 Q2 30 4 22 Q6 15 14 17 Q16 6 28 7 Q36 1 45 8 Q56 4 60 14 Q72 13 74 22 Q76 30 66 30 Z"
        fill="currentColor" stroke="#2E2A33" strokeOpacity=".25" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function Fuji(p: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 100 44" aria-hidden="true" {...p}>
      <path d="M2 43 L38 8 Q42 4 50 4 Q58 4 62 8 L98 43 Z" fill="#7C9CC4" stroke="#2E2A33" strokeOpacity=".35" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M38 8 Q42 4 50 4 Q58 4 62 8 L70 16 L64 14 L59 19 L53 14 L47 19 L41 14 L33 17 Z" fill="#FFFDF8" />
    </svg>
  );
}

export function Tower(p: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 40 70" aria-hidden="true" {...p}>
      <path d="M14 68 L17 26 L23 26 L26 68 Z" fill="#F4EEDF" stroke="#2E2A33" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6 14 L34 14 L30 26 L10 26 Z" fill="#6FA8DC" stroke="#2E2A33" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M4 10 Q20 2 36 10 L34 14 L6 14 Z" fill="#B8282E" stroke="#2E2A33" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="20" cy="4" r="2.4" fill="#C9A96E" stroke="#2E2A33" strokeWidth="1.2" />
    </svg>
  );
}

export function Suitcase(p: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 60 64" aria-hidden="true" {...p}>
      <path d="M22 12 V6 Q22 3 25 3 H35 Q38 3 38 6 V12" fill="none" stroke="#2E2A33" strokeWidth="2.4" />
      <rect x="6" y="12" width="48" height="44" rx="9" fill="#B8282E" stroke="#2E2A33" strokeWidth="2" />
      <path d="M20 12 V56 M40 12 V56" stroke="#8E1D22" strokeWidth="3" />
      <circle cx="16" cy="60" r="3" fill="#2E2A33" /><circle cx="44" cy="60" r="3" fill="#2E2A33" />
      <rect x="24" y="26" width="12" height="9" rx="2" fill="#E3CF9F" stroke="#2E2A33" strokeWidth="1.4" />
    </svg>
  );
}

export function Sea(p: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 30" aria-hidden="true" preserveAspectRatio="none" {...p}>
      <path d="M0 12 Q10 6 20 12 T40 12 T60 12 T80 12 T100 12 T120 12 V30 H0 Z" fill="#7FD1D9" />
      <path d="M0 18 Q10 13 20 18 T40 18 T60 18 T80 18 T100 18 T120 18 V30 H0 Z" fill="#3FA9B5" />
    </svg>
  );
}

/** ホーム上部の小さな空の風景 */
export function SkyScene() {
  return (
    <div className="pointer-events-none relative h-full w-full overflow-hidden" aria-hidden="true">
      <Cloud className="anim-drift absolute left-[8%] top-2 w-14 text-white dark:text-night-3" />
      <Cloud className="anim-drift absolute right-[4%] top-6 w-10 text-white/90 dark:text-night-3" style={{ animationDelay: '-3s' }} />
      <Fuji className="absolute bottom-0 right-[18%] w-24 opacity-90" />
      <Tower className="absolute bottom-0 left-[6%] w-5" />
      <Plane className="anim-float absolute left-[34%] top-3 w-24" />
    </div>
  );
}

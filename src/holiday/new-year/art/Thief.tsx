/** Зелёный воришка с мешком, 120×60 — в размер логотипа. Персонаж свой, а не
 * Гринч из книги и фильмов: тот защищён авторским правом. */
export default function Thief({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 60" aria-hidden="true">
      <defs>
        <radialGradient id="ny-thief" cx=".4" cy=".3" r=".8">
          <stop offset="0" stopColor="#9ad332" />
          <stop offset="1" stopColor="#3f7a0c" />
        </radialGradient>
        <radialGradient id="ny-loot" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#c67a3a" />
          <stop offset="1" stopColor="#6b3410" />
        </radialGradient>
        <radialGradient id="ny-thief-eye" cx=".5" cy=".5" r=".6">
          <stop offset="0" stopColor="#fef9c3" />
          <stop offset="1" stopColor="#facc15" />
        </radialGradient>
      </defs>
      {/* Мешок с добычей: складки, заплатка, верёвка */}
      <path d="M72 58C64 44 72 27 86 23L98 23C113 28 119 45 110 58Z" fill="url(#ny-loot)" />
      <path d="M84 23Q79 15 85 13Q89 17 92 12Q96 17 100 13Q104 16 99 23Z" fill="#b8682b" />
      <path d="M87 21L86 16M92 21V16M96 21L98 16M82 30Q76 42 78 54M104 30Q111 42 108 54" stroke="#5a2a0c" strokeWidth="1.200" fill="none" strokeLinecap="round" />
      <path d="M83 23Q92 25.500 100 23M98 24Q104 27 102 32" stroke="#fbbf24" strokeWidth="2.600" fill="none" strokeLinecap="round" />
      <path d="M92 38L103 36.500L104 47L93 48Z" fill="#d97706" stroke="#fde68a" strokeWidth=".9" strokeDasharray="2 1.500" />
      {/* Тело и рука, придерживающая мешок */}
      <path d="M12 60C12 47 24 43 38 43S64 47 64 60Z" fill="#45700d" />
      <path d="M56 54Q68 56 76 46" stroke="#45700d" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M58 57l3 2M64 57l3 1M70 54l3 0M18 54l-2 4M25 56l-1 3" stroke="#a3e635" strokeWidth="1" strokeLinecap="round" />
      <path d="M75 42L82 41M76 46L84 46M75 50L82 51" stroke="#7fbf24" strokeWidth="3" strokeLinecap="round" />
      <path d="M82 41h1.500M84 46h1.500M82 51h1.500" stroke="#fef3c7" strokeWidth="1.600" strokeLinecap="round" />
      {/* Уши и лохматая голова */}
      <path d="M20 26L3 14Q4 30 20 36Z M56 26L73 14Q72 30 56 36Z" fill="#5c9a14" />
      <path d="M19 27L8 19Q10 28 19 32Z M57 27L68 19Q66 28 57 32Z" fill="#f2b8a0" />
      <path
        d="M18 30L15 26L20 24L17 19L22 18L20 11L26 13L26 5L32 9L36 1L40 8L46 3L48 11L55 8L54 16L59 18L56 23L61 26L58 30L60 35L56 37C54 45 47 49 38 49S22 45 20 37L16 35Z"
        fill="url(#ny-thief)"
      />
      <path
        d="M27 12l1 5M33 9l1 5M39 9v5M45 11l-1 4M50 14l-2 4M22 33l2 1M53 40l-3 0M25 41l2 1M30 46l1-2M45 46l-1-2"
        stroke="#d9f99d"
        strokeWidth="1"
        strokeLinecap="round"
        opacity=".8"
      />
      {/* Хитрый прищур */}
      <ellipse cx="30" cy="25" rx="6" ry="5" fill="url(#ny-thief-eye)" />
      <ellipse cx="46" cy="25" rx="6" ry="5" fill="url(#ny-thief-eye)" />
      <ellipse cx="32.500" cy="26" rx="2.300" ry="2.600" fill="#b91c1c" />
      <ellipse cx="48.500" cy="26" rx="2.300" ry="2.600" fill="#b91c1c" />
      <circle cx="32.700" cy="26" r="1.100" fill="#111" />
      <circle cx="48.700" cy="26" r="1.100" fill="#111" />
      <circle cx="33.500" cy="24.900" r=".6" fill="#fff" />
      <circle cx="49.500" cy="24.900" r=".6" fill="#fff" />
      <path d="M22 16L28 19L30 18L36 23L35 26L29 23.500L22 21Z M54 14L48 18L46 17L40 23L41 26L47 22.500L54 20Z" fill="#2c4a0b" />
      <path d="M25 30.500Q30 32.500 34 30M42 30Q46 32.500 51 30.500" stroke="#3f7a0c" strokeWidth="1" fill="none" />
      <path d="M35.500 31Q38 28.500 40.500 31Q40 34 38 34T35.500 31Z" fill="#2c4a0b" />
      {/* Ухмылка до ушей, один угол выше другого */}
      <path d="M23 35Q38 42 55 31Q52 45 38 45Q27 45 23 35Z" fill="#3f0d12" />
      <path d="M32 43Q38 40 45 42.500Q41 45 38 45T32 43Z" fill="#e11d48" />
      <path d="M25 36Q38 42 54 32.500L52 37Q38 44 27 39Z" fill="#fefce8" />
      <path d="M29.500 37.500V40.500M34 39V41.800M38.500 39.500V42M43 38.800V41.300M47.500 36.800V39.500M51 34.500V37.500" stroke="#a8a29e" strokeWidth=".6" />
      <path d="M20.500 33Q22 35 24 35M53 30Q56 30 57 27.500" stroke="#2c4a0b" strokeWidth="1.500" fill="none" strokeLinecap="round" />
      {/* Полосатый шарф с бахромой */}
      <path d="M22 47Q38 55 54 47L56 52Q38 60 20 52Z" fill="#7c3aed" />
      <path d="M20 50L16 59L22 60L25 52Z" fill="#6d28d9" />
      <path d="M29 50L28 55M38 51.500V56.500M47 50L48 55M18.500 54.500L23.500 56" stroke="#fde047" strokeWidth="2.200" />
    </svg>
  );
}

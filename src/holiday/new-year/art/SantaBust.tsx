/** Санта по пояс, в квадрате 60×60. Один рисунок и для саней, и для логотипа. */
export default function SantaBust({ transform }: { transform?: string }) {
  return (
    <g transform={transform}>
      <defs>
        <linearGradient id="ny-coat" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ef4444" />
          <stop offset="1" stopColor="#8f1414" />
        </linearGradient>
        <radialGradient id="ny-face" cx=".4" cy=".35" r=".75">
          <stop offset="0" stopColor="#ffe3cb" />
          <stop offset="1" stopColor="#eeb18c" />
        </radialGradient>
        <linearGradient id="ny-fur" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d5dfec" />
        </linearGradient>
      </defs>
      {/* Шуба с меховым воротником и складками */}
      <path d="M8 60C8 47 17 41 30 41S52 47 52 60Z" fill="url(#ny-coat)" />
      <path d="M15 60Q14 53 17 48M45 60Q46 53 43 48" stroke="#7f1d1d" strokeWidth="1" fill="none" />
      <path d="M13 48Q12 43 17 43Q20 39 24 41H36Q40 39 43 43Q48 43 47 48Q42 52 38 50H22Q18 52 13 48Z" fill="url(#ny-fur)" />
      {/* Лицо */}
      <circle cx="30" cy="28" r="13" fill="url(#ny-face)" />
      <circle cx="21.300" cy="31" r="2.600" fill="#f28b78" opacity=".75" />
      <circle cx="38.700" cy="31" r="2.600" fill="#f28b78" opacity=".75" />
      {/* Борода с прядями */}
      <path
        d="M16.500 26C12 34 14 41 18 45Q18 50 23 51Q25 56 30 57Q35 56 37 51Q42 50 42 45C46 41 48 34 43.500 26C42 32 37 33 30 33S18 32 16.500 26Z"
        fill="url(#ny-fur)"
      />
      <path
        d="M18.500 36Q19 42 23 45M23 40Q24 47 28 51M30 43V53M37 40Q36 47 32 51M41.500 36Q41 42 37 45"
        stroke="#b4c3d6"
        strokeWidth=".9"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M26 38.500Q30 43 34 38.500Q30 40 26 38.500Z" fill="#9f1239" />
      <path d="M30 33C27 30.500 23 31 20 36Q25 39.500 30 36Q35 39.500 40 36C37 31 33 30.500 30 33Z" fill="#fff" />
      <path d="M30 34.500Q26 37.500 21.500 36M30 34.500Q34 37.500 38.500 36" stroke="#c3cfde" strokeWidth=".8" fill="none" />
      {/* Глаза, брови, нос */}
      <ellipse cx="25.200" cy="27.200" rx="1.700" ry="2" fill="#1f2937" />
      <ellipse cx="34.800" cy="27.200" rx="1.700" ry="2" fill="#1f2937" />
      <circle cx="25.800" cy="26.400" r=".6" fill="#fff" />
      <circle cx="35.400" cy="26.400" r=".6" fill="#fff" />
      <path d="M22.500 24.800Q25 23 27.500 24.500M32.500 24.500Q35 23 37.500 24.800" stroke="#fff" strokeWidth="1.500" fill="none" strokeLinecap="round" />
      <circle cx="30" cy="30.500" r="2.500" fill="#e9745f" />
      <circle cx="29.200" cy="29.700" r=".8" fill="#fff" opacity=".7" />
      {/* Колпак */}
      <path d="M15.500 21C15.500 7 28 1 39 5.500C49 9.500 53 18 53 27C49 23 46 21 44.500 21Z" fill="url(#ny-coat)" />
      <path d="M37 6Q43 12 43.500 20M44 9Q49 15 50 23" stroke="#7f1d1d" strokeWidth="1" fill="none" />
      <path d="M20 14Q24 7 31 6" stroke="#fca5a5" strokeWidth="1.300" fill="none" strokeLinecap="round" opacity=".7" />
      <circle cx="52.500" cy="28" r="4.300" fill="url(#ny-fur)" />
      <path d="M50.500 27Q52 25.500 53.500 27M51.500 30Q53 29 54.500 30" stroke="#b4c3d6" strokeWidth=".7" fill="none" />
      <path
        d="M14 21Q12.500 17.500 16 17Q18 14.500 21 16Q24 14 27 15.700Q30 14 33 15.700Q36 14 39 16Q42 14.500 44 17Q47.500 17.500 46 21Q47 24.500 43.500 24Q41 26 38 24.300Q35 26 32 24.300Q29 26 26 24.300Q23 26 20 24.300Q17 26 15.500 24Q12.500 24 14 21Z"
        fill="url(#ny-fur)"
      />
    </g>
  );
}

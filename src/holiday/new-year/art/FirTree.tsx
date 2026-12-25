import styles from "../HeroScene.module.css";

const CENTER = 100;

type Tier = { top: number; bottom: number; half: number };

/** Ярусы снизу вверх: верхний рисуется последним и ложится на нижние. */
const TIERS: Tier[] = [
  { top: 118, bottom: 216, half: 88 },
  { top: 84, bottom: 172, half: 72 },
  { top: 52, bottom: 128, half: 54 },
  { top: 24, bottom: 82, half: 34 },
];

const round = (value: number) => Math.round(value * 10) / 10;

/** Контур яруса: по бокам торчат концы веток, снизу — бахрома хвои. */
function tierPath({ top, bottom, half }: Tier): string {
  const steps = [1, 2, 3, 4, 5];
  const slope = (side: 1 | -1) =>
    steps.map((step) => {
      const y = round(top + ((bottom - top) * step) / steps.length);
      const x = CENTER + (side * half * step) / steps.length;
      return { tip: `${round(x)} ${y}`, notch: `${round(x - side * half * 0.1)} ${round(y - 1)}` };
    });
  const right = slope(1).map(({ tip, notch }, i) => (i < 4 ? `L${tip}L${notch}` : `L${tip}`));
  const left = slope(-1)
    .reverse()
    .map(({ tip, notch }, i) => (i > 0 ? `L${notch}L${tip}` : `L${tip}`));
  const teeth = Math.round(half / 5);
  const fringe = Array.from({ length: teeth * 2 - 1 }, (_, i) => {
    const x = CENTER + half - (half * 2 * (i + 1)) / (teeth * 2);
    return `L${round(x)} ${round(bottom + (i % 2 ? 5 : -5) + Math.sin((i / (teeth * 2)) * Math.PI) * 7)}`;
  });
  return `M${CENTER} ${top}${right.join("")}${fringe.join("")}${left.join("")}Z`;
}

/** Штрихи хвои, расходятся от ствола. */
function needlesPath({ top, bottom, half }: Tier, shift: number): string {
  const strokes: string[] = [];
  for (let y = top + 14 + shift; y < bottom - 2; y += 9) {
    const reach = (half * (y - top)) / (bottom - top) - 5;
    for (let x = -reach + shift; x <= reach; x += 9) {
      const lean = (x / half) * 7;
      strokes.push(`M${round(CENTER + x)} ${round(y)}l${round(lean)} 6`);
    }
  }
  return strokes.join("");
}

/** Снег, лежащий на обоих скатах яруса. */
function snowPath({ top, bottom, half }: Tier): string {
  const at = (side: number, t: number, drop: number) =>
    `${round(CENTER + side * half * t)} ${round(top + (bottom - top) * t + drop)}`;
  return [1, -1]
    .map(
      (side) =>
        `M${at(side, 0.42, -2)}L${at(side, 1, -1)}Q${at(side, 0.94, 9)} ${at(side, 0.86, 6)}Q${at(side, 0.8, 18)} ${at(side, 0.7, 11)}Q${at(side, 0.62, 21)} ${at(side, 0.54, 11)}Q${at(side, 0.44, 13)} ${at(side, 0.42, -2)}Z`
    )
    .join("");
}

const GARLANDS = ["M80 62Q100 80 122 68", "M62 106Q102 134 144 112", "M46 150Q100 184 160 156", "M32 194Q100 232 174 200"];

/** x, y, цвет. */
const LIGHTS: [number, number, string][] = [
  [84, 66, "#fde047"], [102, 72, "#f87171"], [118, 70, "#60a5fa"],
  [68, 110, "#60a5fa"], [86, 118, "#fde047"], [106, 121, "#f472b6"], [128, 118, "#4ade80"], [142, 113, "#fde047"],
  [52, 154, "#f87171"], [74, 163, "#fde047"], [98, 168, "#60a5fa"], [122, 167, "#f472b6"], [146, 161, "#fde047"],
  [38, 197, "#fde047"], [62, 206, "#f472b6"], [88, 212, "#4ade80"], [114, 213, "#fde047"], [140, 210, "#f87171"], [164, 203, "#60a5fa"],
];

const BAUBLES: [number, number, "red" | "gold" | "blue"][] = [
  [94, 54, "red"], [110, 92, "gold"], [82, 98, "blue"], [122, 142, "red"], [70, 140, "gold"], [98, 146, "blue"],
  [54, 184, "red"], [92, 192, "gold"], [124, 188, "blue"], [152, 184, "red"],
];

const BAUBLE_COLORS = { red: "#dc2626", gold: "#f59e0b", blue: "#2563eb" };
const TWINKLES = [styles.twinkleA, styles.twinkleB, styles.twinkleC];

/** Наряженная заснеженная ёлка. */
export default function FirTree({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 250" aria-hidden="true">
      <defs>
        <linearGradient id="ny-fir" x1="0" x2="1" y1="0" y2=".6">
          <stop offset="0" stopColor="#2f9e58" />
          <stop offset=".5" stopColor="#15703a" />
          <stop offset="1" stopColor="#0b4524" />
        </linearGradient>
        <linearGradient id="ny-trunk" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#92562b" />
          <stop offset="1" stopColor="#4a2510" />
        </linearGradient>
        <radialGradient id="ny-shine" cx=".32" cy=".28" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".15" />
          <stop offset="1" stopColor="#000" stopOpacity=".4" />
        </radialGradient>
      </defs>
      <path d="M90 205H110L113 250H87Z" fill="url(#ny-trunk)" />
      <path d="M95 214L94 244M101 212V246M106 216L107 242" stroke="#3b1c0b" strokeWidth="1.2" />
      {TIERS.map((tier) => (
        <g key={tier.top}>
          <path d={tierPath(tier)} fill="#06301a" transform="translate(0 4)" opacity=".55" />
          <path d={tierPath(tier)} fill="url(#ny-fir)" />
          <path d={needlesPath(tier, 0)} stroke="#4ade80" strokeWidth="1.1" opacity=".5" />
          <path d={needlesPath(tier, 4)} stroke="#052e16" strokeWidth="1.1" opacity=".6" />
          <path d={snowPath(tier)} fill="#bfd6f2" transform="translate(0 2)" />
          <path d={snowPath(tier)} fill="#fff" />
        </g>
      ))}
      {GARLANDS.map((d) => (
        <path key={d} d={d} fill="none" stroke="#fcd34d" strokeWidth="1.6" />
      ))}
      {BAUBLES.map(([x, y, color]) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x} ${y - 9}v4`} stroke="#fcd34d" strokeWidth="1.5" />
          <circle cx={x} cy={y} r="5.5" fill={BAUBLE_COLORS[color]} />
          <circle cx={x} cy={y} r="5.5" fill="url(#ny-shine)" />
        </g>
      ))}
      {LIGHTS.map(([x, y, color], index) => (
        <g key={`${x}-${y}`} className={TWINKLES[index % TWINKLES.length]} fill={color}>
          <circle cx={x} cy={y} r="7" opacity=".35" />
          <circle cx={x} cy={y} r="3.2" />
          <circle cx={x - 1} cy={y - 1} r="1" fill="#fff" />
        </g>
      ))}
      <circle cx="100" cy="17" r="17" fill="#fde047" opacity=".25" className={styles.twinkleA} />
      <path d="M100 1L105 12L117 13L108 21L111 33L100 26.500L89 33L92 21L83 13L95 12Z" fill="#fbbf24" />
      <path d="M100 1L100 18L89 33L92 21L83 13L95 12Z M100 18L117 13L108 21L111 33Z" fill="#fef08a" opacity=".75" />
    </svg>
  );
}

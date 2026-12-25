import SantaBust from "./SantaBust";
import styles from "../SantaFlight.module.css";

/** Нога: шерсть и копыто, качаются вместе. */
function Leg({ className, d, hoof, color }: { className: string; d: string; hoof: string; color: string }) {
  return (
    <g className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={color} strokeWidth="7" />
      <path d={hoof} stroke="#292524" strokeWidth="6.500" />
    </g>
  );
}

/** Олень на скаку, смотрит вправо, в квадрате 130×130. */
function Reindeer({ x, y, isLeader = false }: { x: number; y: number; isLeader?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Leg className={styles.legBack} d="M26 78L14 96L6 102" hoof="M6 102L2 105" color="#7a4a20" />
      <Leg className={styles.legFront} d="M70 78L88 92L98 87" hoof="M98 87L102 85" color="#7a4a20" />
      <path d="M12 62Q0 58 1 48Q9 50 14 60Z" fill="#fff7e6" />
      <path d="M8 68C8 54 24 52 42 54C56 55 64 50 72 38L88 48C86 70 76 86 56 86H28C14 86 8 78 8 68Z" fill="url(#ny-hide)" />
      <path d="M20 83Q42 92 64 81Q44 76 20 83Z" fill="#fbe7c2" />
      {/* Светлая грудь и пятнышки */}
      <path d="M82 50Q86 60 78 74Q72 66 74 56Z" fill="#fbe7c2" />
      <path d="M20 63h.1M27 59h.1M29 67h.1M54 61h.1M51 69h.1M60 66h.1" stroke="#f6dcae" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M14 74l4 2M22 76l4 2M62 74l4-2M68 62l3-3M34 78l4 1" stroke="#8a5423" strokeWidth="1.500" strokeLinecap="round" />
      <Leg className={styles.legFront} d="M22 80L12 98L17 107" hoof="M17 107L19 111" color="#b97a35" />
      <Leg className={styles.legBack} d="M66 80L84 98L94 98" hoof="M94 98L99 98" color="#b97a35" />
      {/* Рога */}
      <g strokeLinecap="round" fill="none">
        <path d="M84 24Q74 14 76 0M77 12L66 6M75 5L69 -3M90 22Q92 10 102 4M93 13L88 2M97 7L98 -3" stroke="#8b5e2e" strokeWidth="4.500" />
        <path d="M84 24Q74 14 76 0M90 22Q92 10 102 4" stroke="#ecd0a0" strokeWidth="1.500" />
      </g>
      <path d="M78 30L62 23Q65 35 78 37Z" fill="#a86c2d" />
      <path d="M75 31L66 26.500Q69 32 75 34Z" fill="#f3b9a0" />
      {/* Голова */}
      <path d="M72 38C72 24 84 20 94 24L112 32Q118 40 108 45L90 50Z" fill="url(#ny-hide)" />
      <path d="M102 38Q112 37 112 42Q106 47 98 46Z" fill="#fbe7c2" />
      <path d="M102 43.500Q106 43.500 109 41" stroke="#6b3f18" strokeWidth="1.200" fill="none" strokeLinecap="round" />
      <ellipse cx="93" cy="31" rx="2.700" ry="3.200" fill="#1c1917" />
      <circle cx="94" cy="29.800" r="1" fill="#fff" />
      <path d="M89 26.500Q92 24.500 96 26" stroke="#6b3f18" strokeWidth="1.500" fill="none" strokeLinecap="round" />
      {isLeader && <circle cx="113" cy="36" r="10" fill="#ef4444" opacity=".35" />}
      <circle cx="113" cy="36" r="5" fill={isLeader ? "#ef4444" : "#3f2a1c"} />
      <circle cx="111.500" cy="34.500" r="1.500" fill="#fff" opacity=".8" />
      {/* Сбруя с бубенцами */}
      <path d="M84 44L96 50M98 27L95 48" stroke="#b91c1c" strokeWidth="2.200" fill="none" />
      <path d="M66 45L87 58" stroke="#dc2626" strokeWidth="6.500" strokeLinecap="round" />
      <path d="M66 45L87 58" stroke="#fcd34d" strokeWidth="1.200" strokeDasharray="2 3" />
      <path d="M42 54Q46 70 42 87M42 66Q60 70 78 56" stroke="#dc2626" strokeWidth="4" fill="none" />
      {[
        [70, 51],
        [77, 56],
        [84, 60],
      ].map(([cx, cy]) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r="3.300" fill="#f59e0b" />
          <circle cx={cx - 1} cy={cy - 1} r="1.100" fill="#fef3c7" />
        </g>
      ))}
      <path d="M30 53Q42 49 54 54L53 68Q42 64 31 68Z" fill="#166534" />
      <path d="M31 66Q42 62 53 66" stroke="#fcd34d" strokeWidth="2.500" fill="none" />
    </g>
  );
}

function Gift({ x, y, size, color, ribbon }: { x: number; y: number; size: number; color: string; ribbon: string }) {
  const middle = x + size / 2;
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} rx="2" fill={color} />
      <path d={`M${x + size * 0.72} ${y}h${size * 0.28}v${size}h${-size * 0.28}Z`} fill="#000" opacity=".2" />
      <path d={`M${middle} ${y}v${size}M${x} ${y + size / 2}h${size}`} stroke={ribbon} strokeWidth="3.500" />
      <path d={`M${middle} ${y}q-10 -11 -10 -3q0 4 10 3q10 -11 10 -3q0 4 -10 3Z`} fill="none" stroke={ribbon} strokeWidth="2.500" />
    </g>
  );
}

/** Санта в санях с двумя оленями, летят вправо. */
export default function Sleigh({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 560 200" aria-hidden="true">
      <defs>
        <linearGradient id="ny-hide" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#dba159" />
          <stop offset="1" stopColor="#a86c2d" />
        </linearGradient>
        <linearGradient id="ny-sleigh" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e63636" />
          <stop offset="1" stopColor="#7f1010" />
        </linearGradient>
        <linearGradient id="ny-gold" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
        <radialGradient id="ny-sack" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#c67a3a" />
          <stop offset="1" stopColor="#6b3410" />
        </radialGradient>
      </defs>

      {/* Мешок, из которого торчат подарки */}
      <Gift x={42} y={30} size={24} color="#16a34a" ribbon="#fef3c7" />
      <Gift x={70} y={24} size={26} color="#2563eb" ribbon="#fde047" />
      <path d="M98 50V22Q98 13 106 14T112 24" stroke="#fff" strokeWidth="5.500" fill="none" strokeLinecap="round" />
      <path d="M98 50V22Q98 13 106 14T112 24" stroke="#dc2626" strokeWidth="5.500" fill="none" strokeDasharray="5 5" />
      <path d="M38 116C22 86 36 56 50 50Q76 42 102 50C116 58 122 90 106 118Z" fill="url(#ny-sack)" />
      <path d="M44 53Q56 47 62 53T80 51T102 53" stroke="#5a2a0c" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M52 62Q44 78 50 98M68 60Q64 74 66 92M92 62Q100 78 96 96" stroke="#5a2a0c" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" />
      <path d="M72 70L88 68L90 82L74 84Z" fill="#d97706" />
      <path d="M72 70L88 68L90 82L74 84Z" fill="none" stroke="#fde68a" strokeWidth="1.500" strokeDasharray="3 2" />

      {/* Санта; рука машет */}
      <SantaBust transform="translate(98 34) scale(1.6)" />
      <g className={styles.wave}>
        <path d="M168 112L192 82" stroke="#b91c1c" strokeWidth="18" strokeLinecap="round" />
        <path d="M163 104L183 80" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" opacity=".7" />
        <path d="M185 78L201 91" stroke="#dbe4ef" strokeWidth="11" strokeLinecap="round" />
        <path d="M185 76L201 89" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        <path d="M192 78Q188 62 199 60Q211 60 210 72Q209 80 201 83Z" fill="#15803d" />
        <path d="M194 75Q185 73 187 67Q190 64 196 70Z" fill="#15803d" />
        <path d="M198 64Q205 63 206 70" stroke="#86efac" strokeWidth="1.500" fill="none" strokeLinecap="round" />
      </g>

      {/* Поводья */}
      <path d="M208 122Q262 134 336 92M348 94Q400 118 478 82" stroke="#7c2d12" strokeWidth="4.500" fill="none" />
      <path d="M208 122Q262 134 336 92M348 94Q400 118 478 82" stroke="#fcd34d" strokeWidth="2" fill="none" />

      {/* Полозья */}
      <path d="M72 158L64 178M108 158V178M150 158V178M178 158L186 178" stroke="url(#ny-gold)" strokeWidth="5" />
      <path d="M26 178H206C234 178 246 162 238 148C232 140 222 146 227 154" stroke="#92400e" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M26 176.500H206C233 176.500 244 161 237 149" stroke="#fcd34d" strokeWidth="4.500" fill="none" strokeLinecap="round" />

      {/* Корпус саней */}
      <path
        d="M24 88C10 88 8 108 22 114C30 134 32 158 56 160H186C212 160 226 142 226 120C226 106 208 106 208 120C208 130 200 134 188 134H122C104 134 100 116 88 104C70 88 48 88 24 88Z"
        fill="url(#ny-sleigh)"
      />
      <path d="M34 134Q38 152 58 154H184Q204 154 214 138" stroke="#fcd34d" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path
        d="M24 90C48 90 68 90 86 106C98 118 102 136 122 136H188C202 136 210 130 210 120"
        stroke="#92400e"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M24 89C48 89 68 89 86 105C98 117 102 135 122 135H188C202 135 210 129 210 119"
        stroke="#fcd34d"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M22 96Q14 100 22 106Q30 104 26 99" stroke="#fcd34d" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* Узор: завитки и звезда */}
      <path
        d="M104 146Q114 138 122 146T140 146Q148 138 156 146T174 146Q180 140 188 145M40 112Q50 104 56 112Q58 120 50 119"
        stroke="#fcd34d"
        strokeWidth="2.500"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M74 118L79 128L90 129L82 137L84 148L74 142L64 148L66 137L58 129L69 128Z" fill="url(#ny-gold)" />
      <path d="M74 118L74 134L64 148L66 137L58 129L69 128Z M74 134L90 129L82 137L84 148Z" fill="#fff7cc" opacity=".6" />

      <Reindeer x={270} y={38} />
      <Reindeer x={410} y={26} isLeader />
    </svg>
  );
}

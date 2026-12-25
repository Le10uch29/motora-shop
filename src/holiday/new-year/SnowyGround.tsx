import FirTree from "./art/FirTree";
import styles from "./HeroScene.module.css";

/** Блёстки на снегу: отступ слева и снизу, в процентах полосы. */
const GLINTS: [number, number][] = [
  [3, 20], [11, 31], [24, 14], [33, 26], [43, 12], [52, 22], [61, 10], [70, 27], [79, 15], [88, 30], [96, 19],
];

const TWINKLES = [styles.twinkleA, styles.twinkleB, styles.twinkleC];

function Gift({ className, color, ribbon }: { className: string; color: string; ribbon: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 11Q8 -1 6 6Q5 12 20 11Q34 -1 35 6Q35 12 20 11Z" fill="none" stroke={ribbon} strokeWidth="3" />
      <path d="M4 18H36V40H4Z" fill={color} />
      <path d="M2 11H38V19H2Z" fill={color} />
      <path d="M2 19H38V21H4V40H2Z M28 19H36V40H28Z" fill="#000" opacity=".18" />
      <path d="M17 11H23V40H17Z" fill={ribbon} />
    </svg>
  );
}

/** Нижняя полоса баннера: сугробы и ёлки. Высота — в HeroScene.module.css
 * (.ground). Сугробы тянутся на любую ширину, ёлки сохраняют пропорции. */
export default function SnowyGround() {
  return (
    <div className={styles.ground} aria-hidden="true">
      <svg className={styles.driftBack} viewBox="0 0 1000 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ny-drift-back" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#dbeafe" />
            <stop offset="1" stopColor="#93b4dd" />
          </linearGradient>
        </defs>
        <path
          d="M0 34C60 8 130 6 200 34S330 62 420 40S560 14 650 36S790 58 850 30S960 8 1000 28V100H0Z"
          fill="url(#ny-drift-back)"
        />
      </svg>

      <FirTree className={`${styles.tree} ${styles.treeLeftSmall}`} />
      <FirTree className={`${styles.tree} ${styles.treeLeft}`} />
      <FirTree className={`${styles.tree} ${styles.treeRight}`} />
      <FirTree className={`${styles.tree} ${styles.treeRightSmall}`} />
      <Gift className={`${styles.gift} ${styles.giftLeft}`} color="#dc2626" ribbon="#fde047" />
      <Gift className={`${styles.gift} ${styles.giftRight}`} color="#2563eb" ribbon="#fff" />

      <svg className={styles.driftFront} viewBox="0 0 1000 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ny-drift-front" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".55" stopColor="#eef5ff" />
            <stop offset="1" stopColor="#c3d8f2" />
          </linearGradient>
        </defs>
        <path
          d="M0 40C70 66 150 60 230 34S380 10 470 38S610 70 700 44S860 16 1000 48V100H0Z"
          fill="url(#ny-drift-front)"
        />
        <path d="M230 34C300 12 380 10 470 38C400 34 330 52 270 82C290 58 270 42 230 34Z" fill="#c9dcf5" opacity=".55" />
        <path d="M700 44C770 22 860 16 1000 48C900 44 830 58 770 86C780 62 750 50 700 44Z" fill="#c9dcf5" opacity=".55" />
        <path d="M0 40C70 66 150 60 230 34C170 74 90 84 0 74Z" fill="#dbe8fa" opacity=".6" />
      </svg>

      {GLINTS.map(([left, bottom], index) => (
        <span
          key={left}
          className={`${styles.glint} ${TWINKLES[index % TWINKLES.length]}`}
          style={{ left: `${left}%`, bottom: `${bottom}%` }}
        />
      ))}
    </div>
  );
}

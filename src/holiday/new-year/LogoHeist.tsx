"use client";

import { useEffect, useState, type ReactNode } from "react";
import SantaBust from "./art/SantaBust";
import Thief from "./art/Thief";
import { HEIST_DURATION_MS, nextHeistPhase, type HeistPhase } from "./heist";
import styles from "./LogoHeist.module.css";

/** Логотип, который время от времени крадут и возвращают. Сценарий и время —
 * в heist.ts. Сам логотип всегда остаётся в разметке и держит размер, поэтому
 * шапка не прыгает, а ссылка на главную работает и во время «кражи». */
export default function LogoHeist({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<HeistPhase>("idle");

  useEffect(() => {
    const timer = setTimeout(() => setPhase(nextHeistPhase(phase)), HEIST_DURATION_MS[phase]);
    return () => clearTimeout(timer);
  }, [phase]);

  return (
    <span className={styles.stage} data-phase={phase}>
      <span className={styles.logo}>{children}</span>
      <Thief className={styles.thief} />
      <svg className={styles.santa} viewBox="0 0 120 60" aria-hidden="true">
        <SantaBust />
        <path d="M46 54Q56 56 62 48" stroke="#c81e1e" strokeWidth="8" fill="none" strokeLinecap="round" />
        <circle cx="63" cy="46" r="4.500" fill="#166534" />
      </svg>
    </span>
  );
}

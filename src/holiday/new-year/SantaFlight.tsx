"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/locales";
import Sleigh from "./art/Sleigh";
import { GREETING } from "./greeting";
import styles from "./SantaFlight.module.css";

/** Дать баннеру показаться, прежде чем закрывать его Сантой. */
const START_DELAY_MS = 800;

// Один прилёт на заход: при переходах внутри сайта и смене языка Санта не
// повторяется, а после обновления страницы прилетает снова.
let hasFlown = false;

export default function SantaFlight({ locale }: { locale: Locale }) {
  const [isFlying, setIsFlying] = useState(false);

  useEffect(() => {
    if (hasFlown) return;
    const timer = setTimeout(() => {
      hasFlown = true;
      setIsFlying(true);
    }, START_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!isFlying) return null;

  return (
    <div className={styles.sky}>
      <div
        className={styles.flight}
        // События вложенных анимаций всплывают сюда же — нужна только своя.
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setIsFlying(false);
        }}
      >
        <p className={styles.greeting}>{GREETING[locale]}</p>
        <Sleigh className={styles.sleigh} />
      </div>
    </div>
  );
}

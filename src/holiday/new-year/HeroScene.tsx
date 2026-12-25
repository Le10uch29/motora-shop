import type { Locale } from "@/i18n/locales";
import styles from "./HeroScene.module.css";
import SantaFlight from "./SantaFlight";
import Snowfall from "./Snowfall";
import SnowyGround from "./SnowyGround";

/** Всё, что лежит поверх баннера. Снег и ёлки — постоянно, Санта пролетает
 * один раз за заход. */
export default function HeroScene({ locale }: { locale: Locale }) {
  return (
    <>
      <Snowfall className={styles.snowfall} />
      <SantaFlight locale={locale} />
      <SnowyGround />
    </>
  );
}

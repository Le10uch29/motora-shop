import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import { ACTIVE_HOLIDAY } from "./config";
import HolidayBoundary from "./HolidayBoundary";
import { HOLIDAYS } from "./registry";
import type { HolidayTheme } from "./types";

/**
 * Места, где сайт пускает к себе праздник. Остальной код знает только про эти
 * три компонента и никогда не импортирует конкретный праздник напрямую —
 * поэтому выключение не требует правок нигде, кроме config.ts.
 */
async function loadTheme(): Promise<HolidayTheme> {
  if (!ACTIVE_HOLIDAY) return {};
  try {
    return await HOLIDAYS[ACTIVE_HOLIDAY]();
  } catch (error) {
    // Украшение не должно ронять магазин.
    console.error(`Holiday "${ACTIVE_HOLIDAY}" failed to load`, error);
    return {};
  }
}

export async function HolidayBackground() {
  const { Background } = await loadTheme();
  if (!Background) return null;
  return (
    <HolidayBoundary>
      <Background />
    </HolidayBoundary>
  );
}

export async function HolidayHero({ locale }: { locale: Locale }) {
  const { HeroOverlay } = await loadTheme();
  if (!HeroOverlay) return null;
  return (
    <HolidayBoundary>
      <HeroOverlay locale={locale} />
    </HolidayBoundary>
  );
}

/** Без праздника (и при ошибке в нём) — просто сам логотип. */
export async function HolidayLogo({ children }: { children: ReactNode }) {
  const { Logo } = await loadTheme();
  if (!Logo) return children;
  return (
    <HolidayBoundary fallback={children}>
      <Logo>{children}</Logo>
    </HolidayBoundary>
  );
}

import type { ComponentType, ReactNode } from "react";
import type { Locale } from "@/i18n/locales";

/** Все праздники, которые умеет сайт. Имя совпадает с именем папки. */
export const HOLIDAY_IDS = ["new-year"] as const;

export type HolidayId = (typeof HOLIDAY_IDS)[number];

/** Что праздник может добавить на сайт. Любую часть можно не задавать —
 * тогда это место остаётся обычным. */
export type HolidayTheme = {
  /** Украшения за содержимым страницы, по краям экрана.
   * Вставляется прямо перед подвалом. */
  Background?: ComponentType;
  /** Слой поверх баннера на главной. */
  HeroOverlay?: ComponentType<{ locale: Locale }>;
  /** Обёртка вокруг логотипа в шапке; сам логотип приходит в children. */
  Logo?: ComponentType<{ children: ReactNode }>;
};

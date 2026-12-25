import type { HolidayId, HolidayTheme } from "./types";

/** Откуда загрузить каждый праздник. Загрузка отложенная: пока праздник
 * выключен, его код не выполняется. */
export const HOLIDAYS: Record<HolidayId, () => Promise<HolidayTheme>> = {
  "new-year": () => import("./new-year").then((module) => module.newYear),
};

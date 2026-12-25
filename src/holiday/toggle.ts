import { HOLIDAY_IDS, type HolidayId } from "./types";

const ACTIVE_LINE = /(export const ACTIVE_HOLIDAY: HolidayId \| null = )(null|"[^"]*")(;)/;

/** Разбирает аргумент команды: «off» — выключить, имя — включить праздник,
 * всё остальное — undefined (опечатка). */
export function parseHolidayArg(arg: string): HolidayId | null | undefined {
  if (arg === "off") return null;
  return HOLIDAY_IDS.find((id) => id === arg);
}

/** Текст config.ts, в котором включён нужный праздник. */
export function withActiveHoliday(source: string, id: HolidayId | null): string {
  if (!ACTIVE_LINE.test(source)) {
    throw new Error("В src/holiday/config.ts не найдена строка ACTIVE_HOLIDAY");
  }
  return source.replace(ACTIVE_LINE, `$1${id ? `"${id}"` : "null"}$3`);
}

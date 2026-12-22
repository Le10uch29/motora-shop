/**
 * Даты на сайте — по времени магазина, а не того, кто рисует страницу.
 *
 * Без явного часового пояса toLocaleString() берёт пояс среды: сервер
 * (Vercel) живёт по UTC, браузер — по своему. Поэтому заказ, сделанный в
 * Тбилиси в 20:30, показывался как 16:30 или 17:30, а заказ после полуночи
 * по Грузии — вчерашним числом. Все заказы пока оформляются в Грузии, и
 * время показывается тбилисское. Если появятся филиалы в других поясах,
 * пояс надо будет хранить у склада или заказа и передавать сюда.
 */
export const SHOP_TIME_ZONE = "Asia/Tbilisi";

type DateInput = string | number | Date;

/** Дата и время, например «20.12.2026, 20:30:00». */
export function formatDateTime(
  value: DateInput,
  locale: string,
  options: Intl.DateTimeFormatOptions = {}
): string {
  return new Date(value).toLocaleString(locale, { ...options, timeZone: SHOP_TIME_ZONE });
}

/** Только дата, например «20.12.2026». */
export function formatDate(
  value: DateInput,
  locale: string,
  options: Intl.DateTimeFormatOptions = {}
): string {
  return new Date(value).toLocaleDateString(locale, { ...options, timeZone: SHOP_TIME_ZONE });
}

/** Только часы и минуты, например «20:30». */
export function formatTime(value: DateInput, locale: string): string {
  return new Date(value).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: SHOP_TIME_ZONE,
  });
}

/** Поиск заказов по коду товара: своему («006.553»), с префиксом бренда, как
 * код показан на витрине («EL-006.553»), или по любому из OEM-кодов. */

export type ProductCodes = {
  productCode: string | null;
  /** Все OEM-коды одной строкой через «/». */
  originCode: string | null;
  brandInitials: string | null;
};

/** Без точек и пробелов сравниваются только длинные запросы: короткий «006»
 * иначе нашёл бы и «530.060», где эти цифры стоят по разные стороны точки. */
const MIN_COMPACT_LENGTH = 5;
const MIN_QUERY_LENGTH = 3;

function compact(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** Есть ли смысл искать запрос среди кодов: «№100020» — это номер заказа. */
export function canBeProductCode(query: string): boolean {
  const trimmed = query.trim();
  return !trimmed.startsWith("№") && compact(trimmed).length >= MIN_QUERY_LENGTH;
}

export function matchesProductCode(codes: ProductCodes, query: string): boolean {
  if (!canBeProductCode(query)) return false;

  const needle = query.trim().toLowerCase();
  const compactNeedle = compact(needle);
  const ownCode =
    codes.productCode && codes.brandInitials
      ? `${codes.brandInitials}-${codes.productCode}`
      : codes.productCode;
  // Каждый OEM отдельно: иначе запрос мог бы совпасть на стыке двух кодов.
  const candidates = [ownCode, ...(codes.originCode?.split("/") ?? [])];

  return candidates.some((code) => {
    if (!code) return false;
    if (code.toLowerCase().includes(needle)) return true;
    return compactNeedle.length >= MIN_COMPACT_LENGTH && compact(code).includes(compactNeedle);
  });
}

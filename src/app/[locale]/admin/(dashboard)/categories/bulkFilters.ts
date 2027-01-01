/** Адрес страницы «товары категории»: режим, поиск и фильтры. */

export const BULK_PAGE_SIZE = 15;

/** add — все товары, чтобы добавить в категорию; remove — товары категории,
 * чтобы снять с неё. */
export type BulkMode = "add" | "remove";

export type BulkFilters = {
  mode: BulkMode;
  query: string;
  brandId: string | null;
  /** Только товары без единой категории. Имеет смысл лишь при добавлении. */
  uncategorizedOnly: boolean;
};

type RawParams = Record<string, string | string[] | undefined>;

const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

const UUID = /^[0-9a-f-]{36}$/i;

export function parseBulkFilters(params: RawParams): BulkFilters {
  const mode: BulkMode = single(params.mode) === "remove" ? "remove" : "add";
  const brand = single(params.brand);
  return {
    mode,
    query: single(params.q).trim().slice(0, 200),
    brandId: UUID.test(brand) ? brand : null,
    uncategorizedOnly: mode === "add" && single(params.nocat) === "1",
  };
}

export function parsePage(params: RawParams): number {
  const page = Number(single(params.page));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Обратно в параметры адреса — только то, что отличается от обычного. */
export function bulkSearchParams(filters: BulkFilters): Record<string, string | undefined> {
  return {
    mode: filters.mode === "remove" ? "remove" : undefined,
    q: filters.query || undefined,
    brand: filters.brandId ?? undefined,
    nocat: filters.uncategorizedOnly ? "1" : undefined,
  };
}

export function bulkHref(basePath: string, filters: BulkFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(bulkSearchParams(filters))) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

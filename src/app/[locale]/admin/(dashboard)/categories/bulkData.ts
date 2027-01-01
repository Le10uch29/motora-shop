import { createClient } from "@/lib/supabase/server";
import { adminSearchClause, getBrandOptions } from "../products/data";
import type { Locale } from "@/i18n/locales";
import { BULK_PAGE_SIZE, type BulkFilters } from "./bulkFilters";
import { mapProduct, PRODUCT_COLUMNS, type CategoryProductRow, type ProductRow } from "./data";

/** Поиск товаров для страницы «добавить в категорию / снять с категории».
 * Страница и кнопка «выбрать все найденные» идут через один и тот же запрос —
 * иначе выбралось бы не то, что показано. */

export type BulkProductRow = CategoryProductRow & { brandName: string; categoryIds: string[] };

type LinkedRow = { links: { category_id: string }[] };
type BrandedRow = { brands: { name: string } | null };

const PAGE_SIZE = 1000;
/** Так PostgREST отвечает на страницу за концом списка. */
const RANGE_NOT_SATISFIABLE = "PGRST103";

async function searchClauses(query: string): Promise<string[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const brands = await getBrandOptions();
  return words
    .map((word) =>
      adminSearchClause(
        word,
        brands.filter((b) => b.name.toLowerCase().includes(word)).map((b) => b.id)
      )
    )
    .filter((clause): clause is string => clause !== null);
}

/** `scopeIds` — категория с подкатегориями: в режиме снятия ищем только в ней.
 *
 * Категории подключаются связью, а не списком id: список на сотни товаров не
 * помещается в адрес запроса. Связь не размножает строки — товар из двух
 * подкатегорий приходит один раз. */
async function bulkQuery(columns: string, filters: BulkFilters, scopeIds: string[]) {
  const [supabase, clauses] = await Promise.all([createClient(), searchClauses(filters.query)]);

  return (from: number, to: number) => {
    const select = [
      columns,
      "links:product_categories(category_id)",
      ...(filters.mode === "remove" ? ["scope:product_categories!inner(category_id)"] : []),
      ...(filters.uncategorizedOnly ? ["none:product_categories!left(product_id)"] : []),
    ].join(", ");

    let query = supabase.from("products").select(select, { count: "exact" });
    if (filters.mode === "remove") query = query.in("scope.category_id", scopeIds);
    if (filters.uncategorizedOnly) query = query.is("none", null);
    if (filters.brandId) query = query.eq("brand_id", filters.brandId);
    for (const clause of clauses) query = query.or(clause);
    return query
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
  };
}

export async function getBulkProducts(
  locale: Locale,
  filters: BulkFilters,
  scopeIds: string[],
  page: number
): Promise<{ rows: BulkProductRow[]; total: number; page: number }> {
  const run = await bulkQuery(`${PRODUCT_COLUMNS}, brands(name)`, filters, scopeIds);
  const from = (page - 1) * BULK_PAGE_SIZE;
  const { data, count, error } = await run(from, from + BULK_PAGE_SIZE - 1);

  // После действия список мог стать короче, и этой страницы больше нет.
  const pastTheEnd = error?.code === RANGE_NOT_SATISFIABLE || (!error && data.length === 0);
  if (pastTheEnd && page > 1) return getBulkProducts(locale, filters, scopeIds, 1);
  if (error) throw new Error(error.message);

  const rows = (data as unknown as (ProductRow & LinkedRow & BrandedRow)[]).map((row) => ({
    ...mapProduct(row, locale),
    brandName: row.brands?.name ?? "",
    categoryIds: row.links.map((link) => link.category_id),
  }));
  return { rows, total: count ?? 0, page };
}

/** Id всех найденных товаров, по всем страницам. При добавлении товары,
 * которые уже лежат в категории, пропускаются — их и отметить нельзя. */
export async function getBulkProductIds(filters: BulkFilters, scopeIds: string[]): Promise<string[]> {
  const run = await bulkQuery("id", filters, scopeIds);
  const scope = new Set(scopeIds);
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await run(from, from + PAGE_SIZE - 1);
    if (error?.code === RANGE_NOT_SATISFIABLE) return ids;
    if (error) throw new Error(error.message);
    const rows = data as unknown as ({ id: string } & LinkedRow)[];
    ids.push(
      ...rows
        .filter((row) => filters.mode === "remove" || !row.links.some((l) => scope.has(l.category_id)))
        .map((row) => row.id)
    );
    if (rows.length < PAGE_SIZE) return ids;
  }
}

import { cache } from "react";
import { locales, type Locale } from "@/i18n/locales";
import type { BrandSlug } from "@/lib/brands";
import { createClient } from "@/lib/supabase/server";
import { readAllPages } from "@/lib/supabase/paginate";
import { withAvailableStock } from "@/lib/stockReservation";
import { fitmentsOf, type Fitment } from "@/lib/fitments";

export type LocalizedText = Record<Locale, string>;

export type ProductSpec = { label: LocalizedText; value: LocalizedText };

export type Product = {
  id: string;
  slug: string;
  name: LocalizedText;
  /** Every vehicle make this part fits, joined with "; " — for display and
   * search only; filtering goes by {@link fitments}. */
  make: string;
  /** Every vehicle model this part fits, joined with "; ". */
  model: string;
  /** The vehicles this part fits, each a make (a key into {@link makeLabels},
   * "universal" if not make-specific), a model and a year range. */
  fitments: Fitment[];
  /** Parts brand carried by the shop. */
  brand: BrandSlug;
  /** Inclusive model-year range spanning all of {@link fitments}. */
  yearFrom: number;
  yearTo: number;
  /** Base price in Georgian Lari (GEL) */
  price: number;
  oldPrice?: number;
  description: LocalizedText;
  specs: ProductSpec[];
  /** Units currently in stock. A product at 0 is never deleted, it just
   * disappears from the shop until it's restocked. */
  stock: number;
  badge?: LocalizedText;
  /** Shown in the "Popular" section on the home page. */
  isPopular: boolean;
  /** Up to 4 photo URLs. */
  images?: string[];
  /** Manufacturer's original reference code. */
  originCode?: string;
  /** Shop's internal product code. */
  productCode?: string;
};

export function t(text: LocalizedText, locale: Locale): string {
  return text[locale];
}

/** Vehicle makes referenced by {@link Product.make}, keyed by a stable locale-independent id. */
export const makeLabels: Record<string, LocalizedText> = {
  toyota: { ru: "Toyota", az: "Toyota", ka: "Toyota" },
  hyundai: { ru: "Hyundai", az: "Hyundai", ka: "Hyundai" },
  "mercedes-benz": { ru: "Mercedes-Benz", az: "Mercedes-Benz", ka: "Mercedes-Benz" },
  man: { ru: "MAN", az: "MAN", ka: "MAN" },
  kamaz: { ru: "КАМАЗ", az: "KamAZ", ka: "КАМАЗ" },
  zil: { ru: "ЗИЛ", az: "ZİL", ka: "ЗИЛ" },
  universal: { ru: "Универсальный", az: "Universal", ka: "უნივერსალური" },
};

export function makeLabel(makeId: string, locale: Locale): string {
  const label = makeLabels[makeId];
  return label ? t(label, locale) : makeId;
}

/** Localizes and alphabetically sorts a list of make ids for display (e.g. in a filter dropdown). */
export function localizedMakes(
  makeIds: string[],
  locale: Locale
): { id: string; label: string }[] {
  return makeIds
    .map((id) => ({ id, label: makeLabel(id, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

type ProductRow = {
  id: string;
  slug: string;
  name: LocalizedText;
  make: string;
  model: string | null;
  fitments: Fitment[] | null;
  year_from: number;
  year_to: number;
  price: number;
  old_price: number | null;
  description: LocalizedText;
  specs: ProductSpec[] | null;
  stock: number;
  badge: LocalizedText | null;
  images: string[] | null;
  origin_code: string | null;
  product_code: string | null;
  is_popular: boolean;
  brands: { slug: string } | { slug: string }[] | null;
};

const SELECT_COLUMNS =
  "id, slug, name, make, model, fitments, year_from, year_to, price, old_price, description, specs, stock, badge, images, origin_code, product_code, is_popular, brands(slug)";

/* Закончившийся товар (stock = 0) на витрине виден, но после всех товаров в
 * наличии — серым, со штампом «нет в наличии», без ссылки на страницу и без
 * кнопки «в корзину». Покупатель видит, что такая деталь у магазина бывает,
 * но заказать её не может.
 *
 * Postgres не умеет через PostgREST сортировать по выражению «stock > 0»,
 * поэтому списки со страницами собираются из двух запросов: сначала товары в
 * наличии, а когда они кончаются — закончившиеся (см. pageInStockFirst).
 *
 * Страница самого товара (getProductBySlug) и корзина/оформление по-прежнему
 * принимают только товар в наличии. */

/** Одна страница списка, где товары в наличии идут раньше закончившихся.
 *
 * `run(inStock, from, to)` выполняет один и тот же запрос (со всеми фильтрами)
 * для одной из двух частей и возвращает её строки в диапазоне и общее число
 * строк в этой части. */
export async function pageInStockFirst<T>(
  run: (inStock: boolean, from: number, to: number) => PromiseLike<{ data: T[] | null; count: number | null }>,
  from: number,
  size: number
): Promise<{ items: T[]; total: number }> {
  // Первая часть и размер второй — параллельно; вторую дочитываем, только
  // если страница заходит за конец товаров в наличии.
  const [inStock, outProbe] = await Promise.all([run(true, from, from + size - 1), run(false, 0, 0)]);
  const inStockCount = inStock.count ?? 0;
  const outCount = outProbe.count ?? 0;
  const items = [...(inStock.data ?? [])];

  const missing = size - items.length;
  if (missing > 0 && outCount > 0) {
    const outFrom = Math.max(0, from - inStockCount);
    if (outFrom < outCount) {
      const rest = await run(false, outFrom, outFrom + missing - 1);
      items.push(...(rest.data ?? []));
    }
  }
  return { items, total: inStockCount + outCount };
}

/** Товары в наличии раньше закончившихся, порядок внутри частей сохраняется. */
function inStockFirst<T extends { stock: number }>(products: T[]): T[] {
  return [...products.filter((p) => p.stock > 0), ...products.filter((p) => p.stock <= 0)];
}

function mapRow(row: ProductRow): Product {
  const brand = Array.isArray(row.brands) ? row.brands[0] : row.brands;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    make: row.make,
    model: row.model ?? "",
    fitments: fitmentsOf({ ...row, yearFrom: row.year_from, yearTo: row.year_to }),
    brand: brand?.slug ?? "",
    yearFrom: row.year_from,
    yearTo: row.year_to,
    price: Number(row.price),
    oldPrice: row.old_price != null ? Number(row.old_price) : undefined,
    description: row.description,
    specs: row.specs ?? [],
    stock: row.stock,
    badge: row.badge ?? undefined,
    images: row.images ?? undefined,
    originCode: row.origin_code ?? undefined,
    productCode: row.product_code ?? undefined,
    isPopular: row.is_popular,
  };
}

/** Percent off, rounded, when `oldPrice` is a valid crossed-out reference price. Undefined otherwise. */
export function discountPercent(product: Product): number | undefined {
  if (!product.oldPrice || product.oldPrice <= product.price) return undefined;
  return Math.round((1 - product.price / product.oldPrice) * 100);
}

// cache() dedupes identical calls within a single request/render — e.g. the
// root layout's Header and a page component both asking for the full
// product list only hit Supabase once, not twice.
export const getAllProducts = cache(async (): Promise<Product[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(SELECT_COLUMNS)
    .gt("stock", 0)
    .order("created_at", { ascending: false });
  return withAvailableStock(((data ?? []) as unknown as ProductRow[]).map(mapRow));
});

/** How many products the shop lists, over the whole catalog — закончившиеся
 * тоже: они видны в каталоге, и число должно совпадать со списком.
 *
 * This is what "Все товары" counts in the category sidebar: it's the shop
 * itself, not the sum of the categories — products nobody has filed yet
 * belong to it too. */
export const getShopProductCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const { count } = await supabase.from("products").select("id", { count: "exact", head: true });
  return count ?? 0;
});

/** One product by slug, or undefined when it doesn't exist *or* is out of
 * stock — a sold-out product's card isn't clickable, and its page 404s like
 * any unknown address, so a bookmark can't reach it either. */
export const getProductBySlug = cache(async (slug: string): Promise<Product | undefined> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(SELECT_COLUMNS)
    .eq("slug", slug)
    .gt("stock", 0)
    .maybeSingle();
  if (!data) return undefined;
  // Страница товара остаётся (остаток есть), но заказать можно только
  // доступное — что не занято неотправленными заказами.
  const [product] = await withAvailableStock([mapRow(data as unknown as ProductRow)]);
  return product;
});

/** Up to `limit` products flagged "popular" — for the home page's featured
 * section, which never needs more than a handful. Filtered in the DB query
 * itself instead of fetching the whole catalog (potentially hundreds of
 * rows, each with a 3-language name/description and an images array) just
 * to throw away everything but 4 of them client-side. */
export const getFeaturedProducts = cache(async (limit = 4): Promise<Product[]> => {
  const supabase = await createClient();
  const { items } = await pageInStockFirst(
    (inStock, from, to) => {
      const query = supabase
        .from("products")
        .select(SELECT_COLUMNS, { count: "exact" })
        .eq("is_popular", true);
      return (inStock ? query.gt("stock", 0) : query.lte("stock", 0))
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to);
    },
    0,
    limit
  );
  return withAvailableStock((items as unknown as ProductRow[]).map(mapRow));
});

/** Сколько id помещать в один запрос: они уходят в адресе, а его длина ограничена. */
const IDS_PER_REQUEST = 100;

/** Товары по списку id — в порядке списка (так их расставил админ в
 * «Акциях»), но закончившиеся уходят в конец, как и везде на витрине.
 * Удалённые товары просто пропускаются. */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const chunks = Array.from({ length: Math.ceil(ids.length / IDS_PER_REQUEST) }, (_, i) =>
    ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST)
  );
  const responses = await Promise.all(
    chunks.map((chunk) => supabase.from("products").select(SELECT_COLUMNS).in("id", chunk))
  );
  const rows = responses.flatMap(({ data }) => (data ?? []) as unknown as ProductRow[]);
  const products = await withAvailableStock(rows.map(mapRow));
  const byId = new Map(products.map((product) => [product.id, product]));
  return inStockFirst(ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p)));
}

// `!inner` makes PostgREST actually filter top-level rows by the embedded
// resource's column — without it, .eq("brands.slug", …) is silently ignored.
const SELECT_COLUMNS_BRAND_FILTER = SELECT_COLUMNS.replace("brands(slug)", "brands!inner(slug)");

/** All products of one brand, filtered in the DB query — for a brand's own
 * page, which otherwise had no reason to pull every other brand's products
 * across the wire just to filter them out client-side. */
export const getProductsByBrandSlug = cache(async (brandSlug: string): Promise<Product[]> => {
  const supabase = await createClient();
  // Постранично: PostgREST отдаёт не больше 1000 строк за ответ, и у крупного
  // бренда товары сверх тысячи молча пропадали бы со страницы. Второй ключ
  // сортировки (id) нужен, чтобы страницы не перекрывались при равных датах.
  const rows = await readAllPages<ProductRow>((from, to) =>
    supabase
      .from("products")
      .select(SELECT_COLUMNS_BRAND_FILTER)
      .eq("brands.slug", brandSlug)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: ProductRow[] | null }>
  );
  return inStockFirst(await withAvailableStock(rows.map(mapRow)));
});

type BrandSlugRow = { brands: { slug: string } | { slug: string }[] | null };

/** Product count per brand slug, computed from a skinny query (just the brand
 * join, none of the other ~15 columns) instead of fetching every product's
 * full row for the /brands listing page. Paged: one response stops at 1000
 * rows, which froze the counts at a total of exactly 1000 across brands. */
export const getProductCountsByBrandSlug = cache(async (): Promise<Record<string, number>> => {
  const supabase = await createClient();
  const rows = await readAllPages<BrandSlugRow>((from, to) =>
    supabase
      .from("products")
      .select("brands(slug)")
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: BrandSlugRow[] | null }>
  );
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const brand = Array.isArray(row.brands) ? row.brands[0] : row.brands;
    if (brand?.slug) counts[brand.slug] = (counts[brand.slug] ?? 0) + 1;
  }
  return counts;
});

export type CartProductSummary = Pick<Product, "id" | "slug" | "name" | "price" | "stock"> & {
  /** Код продукта — по нему покупатель сверяет, что в корзине именно та
   * деталь: названия у запчастей почти одинаковые («Прокладка крышки» —
   * четыре разных товара), и отличает их только код. */
  productCode: string | null;
  /** Первое фото товара для миниатюры в строке корзины, или null. */
  image: string | null;
};

/** Just the columns the cart view renders (name, code, price, stock, photo)
 * instead of every product's full row. The cart itself lives in the browser's
 * localStorage, so the server can't know in advance which product ids to
 * filter for — this still has to fetch every product, but a much lighter
 * row: no description, specs or badge, and only the first photo is kept.
 *
 * Paged, because PostgREST caps one response at 1000 rows: without this a
 * cart holding product №1001 would quietly show as empty. */
export const getProductsForCart = cache(async (): Promise<CartProductSummary[]> => {
  const supabase = await createClient();
  const rows = await readAllPages<{
    id: string;
    slug: string;
    name: LocalizedText;
    price: number;
    stock: number;
    product_code: string | null;
    images: string[] | null;
  }>((from, to) =>
    supabase
      .from("products")
      .select("id, slug, name, price, stock, product_code, images")
      .range(from, to)
  );
  return withAvailableStock(
    rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      price: Number(row.price),
      stock: row.stock,
      productCode: row.product_code ?? null,
      image: row.images?.[0] ?? null,
    }))
  );
});

/** Whether one of a product's vehicles matches the wanted make and/or model —
 * both on the same vehicle, so a part for a MAZDA 6 and a BMW G30 isn't found
 * as a "MAZDA G30". The same rule {@link getCatalogPage} applies in the DB. */
function productFits(fitments: Fitment[], make: string | undefined, model: string | undefined): boolean {
  const wantedModel = model?.trim().toLowerCase();
  return fitments.some(
    (f) => (!make || f.make === make) && (!wantedModel || f.model.toLowerCase() === wantedModel)
  );
}

/** Models grouped by make, both derived live from whatever products
 * currently exist — a make/model with no products left simply isn't in the
 * result, and reappears the moment a matching product is added again. A
 * product fitting several vehicles lists each model under its own make. */
export function computeModelsByMake(products: { fitments: Fitment[] }[]): Record<string, string[]> {
  const byMake: Record<string, Set<string>> = {};
  for (const f of products.flatMap((p) => p.fitments)) {
    if (!f.model) continue;
    (byMake[f.make] ??= new Set()).add(f.model);
  }
  const result: Record<string, string[]> = {};
  for (const [make, models] of Object.entries(byMake)) {
    result[make] = Array.from(models).sort((a, b) => a.localeCompare(b));
  }
  return result;
}

/** One word of a search query, turned into a PostgREST `or=` clause covering
 * the same fields {@link filterProducts} matches on. The words of a query are
 * ANDed (one `.or()` call each) while the fields inside a word are ORed, so
 * "toyota camry" finds a Toyota Camry part the way the in-JS substring match
 * used to — searching for the make and the model at once still works even
 * though they live in different columns. */
export function searchClauseForWord(word: string): string | null {
  // PostgREST's filter-string syntax breaks on these in a raw value.
  const safe = word.replace(/[,()]/g, "").trim();
  if (!safe) return null;

  // Название и описание ищутся на всех языках сразу, а не только на языке
  // сайта: покупатель на грузинской версии часто пишет запрос по-русски, и
  // раньше такой товар не находился, пока не переключишь язык.
  const parts = [
    ...locales.map((l) => `name->>${l}.ilike.%${safe}%`),
    ...locales.map((l) => `description->>${l}.ilike.%${safe}%`),
    `product_code.ilike.%${safe}%`,
    `origin_code.ilike.%${safe}%`,
    `make.ilike.%${safe}%`,
    `model.ilike.%${safe}%`,
  ];

  // "Мерседес" has to find make "mercedes-benz": the localized label only
  // exists in the app, so it's resolved to make ids before querying. `make`
  // lists every make of the part, so each id is looked for inside it. Labels
  // in every language count, for the same reason as the name above.
  const needle = safe.toLowerCase();
  const matchingMakeIds = Object.keys(makeLabels).filter((id) =>
    locales.some((l) => t(makeLabels[id], l).toLowerCase().includes(needle))
  );
  for (const id of matchingMakeIds) parts.push(`make.ilike.%${id}%`);

  return parts.join(",");
}

/** One page of the catalog, filtered, counted and sliced by Postgres itself.
 *
 * The whole catalog used to be fetched and then filtered and paginated in JS —
 * with a few hundred products that meant ~250 KB and well over a second of
 * every catalog render just to show 12 cards. Everything here maps 1:1 onto
 * what {@link filterProducts} did, so results stay the same; only the place
 * the work happens changed. */
export async function getCatalogPage(
  filters: ProductFilters,
  locale: Locale,
  page: number,
  pageSize: number
): Promise<{ items: Product[]; total: number }> {
  const supabase = await createClient();

  let brandId: string | undefined;
  if (filters.brand) {
    // Resolved to an id rather than filtering through `brands!inner(slug)`:
    // an inner join would also drop products whose brand was deleted, which
    // the old in-JS filter kept visible whenever no brand filter was active.
    const { data: brandRow } = await supabase
      .from("brands")
      .select("id")
      .eq("slug", filters.brand)
      .maybeSingle();
    if (!brandRow) return { items: [], total: 0 };
    brandId = brandRow.id;
  }

  // No products at all in the chosen category: answer without asking the
  // database, since `.in("id", [])` would be a pointless round trip.
  if (filters.productIds && filters.productIds.length === 0) {
    return { items: [], total: 0 };
  }

  const run = (inStock: boolean, from: number, to: number) => {
    let query = supabase.from("products").select(SELECT_COLUMNS, { count: "exact" });
    query = inStock ? query.gt("stock", 0) : query.lte("stock", 0);

    if (filters.productIds) query = query.in("id", filters.productIds);
    if (brandId) query = query.eq("brand_id", brandId);
    // One vehicle of the part has to carry both the make and the model (jsonb
    // containment matches them within a single array element), so a part for a
    // MAZDA 6 and a BMW G30 doesn't turn up under "MAZDA G30".
    if (filters.make || filters.model) {
      const wanted: Partial<Fitment> = {};
      if (filters.make) wanted.make = filters.make;
      if (filters.model) wanted.model = filters.model.trim();
      query = query.contains("fitments", JSON.stringify([wanted]));
    }
    // A part fits the wanted years when its own range overlaps them.
    if (filters.yearFrom !== undefined) query = query.gte("year_to", filters.yearFrom);
    if (filters.yearTo !== undefined) query = query.lte("year_from", filters.yearTo);

    for (const word of filters.query?.trim().toLowerCase().split(/\s+/) ?? []) {
      const clause = searchClauseForWord(word);
      if (clause) query = query.or(clause);
    }

    // `id` breaks ties, and it has to: a bulk Excel import writes hundreds of
    // products with the identical created_at, and Postgres is free to return
    // equal rows in any order it likes per query. Ordering by created_at alone
    // therefore made .range() pages overlap and skip products — paging through
    // the catalog showed some twice and hid others entirely. This didn't come
    // up while the whole catalog was fetched and sliced in one go.
    return query
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
  };

  const safePage = page > 0 ? page : 1;
  const { items, total } = await pageInStockFirst(run, (safePage - 1) * pageSize, pageSize);
  return { items: await withAvailableStock((items as unknown as ProductRow[]).map(mapRow)), total };
}

export type ProductFilters = {
  make?: string;
  model?: string;
  brand?: BrandSlug;
  /** Narrows the result to these products and nothing else.
   *
   * This is how the category filter works: the ids are looked up from the
   * join table first (see productIdsInCategories) rather than joining it into
   * the query here. A product filed under two subcategories of one category
   * would otherwise come back twice and be counted twice, which breaks both
   * the result list and its page count. An empty array means "nothing
   * matches", which is different from leaving it out. */
  productIds?: string[];
  yearFrom?: number;
  yearTo?: number;
  query?: string;
};

export function filterProducts(products: Product[], filters: ProductFilters): Product[] {
  const query = filters.query?.trim().toLowerCase();
  return products.filter((p) => {
    if ((filters.make || filters.model) && !productFits(p.fitments, filters.make, filters.model)) {
      return false;
    }
    if (filters.brand && p.brand !== filters.brand) return false;
    if (filters.yearFrom !== undefined && p.yearTo < filters.yearFrom) return false;
    if (filters.yearTo !== undefined && p.yearFrom > filters.yearTo) return false;
    if (query) {
      // Все языки сразу — так же, как поиск по каталогу (searchClauseForWord).
      const vehicles = p.fitments
        .map((f) => `${f.make} ${locales.map((l) => makeLabel(f.make, l)).join(" ")} ${f.model}`)
        .join(" ");
      const texts = locales.map((l) => `${p.name?.[l] ?? ""} ${p.description?.[l] ?? ""}`).join(" ");
      const haystack = `${texts} ${p.productCode ?? ""} ${p.originCode ?? ""} ${vehicles}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function computeCarMakes(products: { fitments: Fitment[] }[]): string[] {
  return Array.from(new Set(products.flatMap((p) => p.fitments.map((f) => f.make)))).sort((a, b) =>
    a.localeCompare(b)
  );
}

export function computeYearBounds(products: Product[]): { min: number; max: number } {
  if (products.length === 0) return { min: 0, max: 0 };
  return {
    min: Math.min(...products.map((p) => p.yearFrom)),
    max: Math.max(...products.map((p) => p.yearTo)),
  };
}

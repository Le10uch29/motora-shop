import { revalidatePath, updateTag } from "next/cache";
import type { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORIES_CACHE_TAG } from "@/lib/categories";
import type { Locale } from "@/i18n/locales";
import { linksToPromote, productsToLink, type ProductLink } from "./linkPlan";

/** Запросы к связям «товар — категория», общие для всех действий раздела.
 *
 * Любая ошибка базы здесь — исключение, а не пустой ответ: от этих списков
 * зависит, что будет снято или удалено, и «не смогли прочитать» нельзя путать
 * с «ничего нет». Действия ловят его и показывают текст администратору. */

type Admin = ReturnType<typeof createAdminClient>;

/** Список id уходит в адрес запроса: на 800 штуках Supabase уже отвечает
 * «Bad Request», поэтому всё идёт порциями. */
const CHUNK_SIZE = 100;
const PARALLEL_CHUNKS = 4;
const PAGE_SIZE = 1000;

/** Revalidates everything a category change can show up on: the admin pages,
 * the catalog and its category pages, and the home page's category block. */
export function revalidateCategories(locale: Locale) {
  updateTag(CATEGORIES_CACHE_TAG);
  revalidatePath(`/${locale}/admin/categories`, "layout");
  revalidatePath(`/${locale}/catalog`, "layout");
  revalidatePath(`/${locale}`);
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "unknown_error";
}

/** Выполняет `run` над порциями id, по несколько одновременно. */
export async function inChunks<T>(ids: string[], run: (chunk: string[]) => Promise<T>): Promise<T[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) chunks.push(ids.slice(i, i + CHUNK_SIZE));

  const results: T[] = [];
  for (let i = 0; i < chunks.length; i += PARALLEL_CHUNKS) {
    results.push(...(await Promise.all(chunks.slice(i, i + PARALLEL_CHUNKS).map(run))));
  }
  return results;
}

const LINK_COLUMNS = "id, product_id, category_id, is_primary";

async function readLinks(
  admin: Admin,
  column: "product_id" | "category_id",
  ids: string[]
): Promise<ProductLink[]> {
  const all: ProductLink[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("product_categories")
      .select(LINK_COLUMNS)
      .in(column, ids)
      .order("created_at")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    all.push(...(data as ProductLink[]));
    if (data.length < PAGE_SIZE) return all;
  }
}

export async function linksOfProducts(admin: Admin, productIds: string[]): Promise<ProductLink[]> {
  return (await inChunks(productIds, (chunk) => readLinks(admin, "product_id", chunk))).flat();
}

/** Товары, лежащие хотя бы в одной из категорий. */
export async function productIdsIn(admin: Admin, categoryIds: string[]): Promise<string[]> {
  const links = await readLinks(admin, "category_id", categoryIds);
  return Array.from(new Set(links.map((link) => link.product_id)));
}

/** Категория вместе с её подкатегориями. */
export async function categoryWithChildren(admin: Admin, categoryId: string): Promise<string[]> {
  const { data, error } = await admin.from("categories").select("id").eq("parent_id", categoryId);
  if (error) throw new Error(error.message);
  return [categoryId, ...data.map((row) => row.id as string)];
}

/**
 * Where a product filed under `categoryId` actually ends up.
 *
 * Picking a top-level category means "this category, subcategory not stated",
 * which is exactly what its "Разное" is for — the same rule the Excel import
 * follows. A category whose "Разное" was deleted by hand keeps the product on
 * itself rather than losing it.
 *
 * `placeholderIds` — наоборот, для настоящей подкатегории: места, означающие
 * «в этой категории, но подкатегория не указана». Когда подкатегорию указали,
 * связь с ними больше не нужна.
 */
export async function resolveTarget(
  admin: Admin,
  categoryId: string
): Promise<{ id: string; placeholderIds: string[] }> {
  const { data: category, error } = await admin
    .from("categories")
    .select("id, parent_id, is_default")
    .eq("id", categoryId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!category) throw new Error("category_not_found");

  const rootId: string = category.parent_id ?? category.id;
  const { data: fallback, error: fallbackError } = await admin
    .from("categories")
    .select("id")
    .eq("parent_id", rootId)
    .eq("is_default", true)
    .maybeSingle();
  if (fallbackError) throw new Error(fallbackError.message);

  if (category.parent_id === null) return { id: fallback?.id ?? categoryId, placeholderIds: [] };
  if (category.is_default) return { id: categoryId, placeholderIds: [] };
  return { id: categoryId, placeholderIds: fallback ? [rootId, fallback.id] : [rootId] };
}

/** У каждого товара с категориями должна быть основная — по ней строятся
 * «хлебные крошки» и колонка категории. Назначает её тем, у кого её нет. */
export async function ensurePrimary(admin: Admin, productIds: string[], preferredId?: string) {
  await inChunks(productIds, async (chunk) => {
    const promote = linksToPromote(await readLinks(admin, "product_id", chunk), preferredId);
    if (promote.length === 0) return;
    const { error } = await admin.from("product_categories").update({ is_primary: true }).in("id", promote);
    if (error) throw new Error(error.message);
  });
}

/** Links products to a category, skipping the ones already there, and makes
 * it the primary category of every product that hasn't got one — so a product
 * filed for the first time gets its main category without anyone choosing.
 * Возвращает, сколько товаров действительно добавлено. */
export async function attachProducts(admin: Admin, productIds: string[], targetId: string): Promise<number> {
  if (productIds.length === 0) return 0;
  const target = await resolveTarget(admin, targetId);

  const added = await inChunks(productIds, async (chunk) => {
    const missing = productsToLink(await readLinks(admin, "product_id", chunk), chunk, target.id);
    if (missing.length > 0) {
      const { error } = await admin.from("product_categories").upsert(
        missing.map((productId) => ({ product_id: productId, category_id: target.id, is_primary: false })),
        { onConflict: "product_id,category_id", ignoreDuplicates: true }
      );
      if (error) throw new Error(error.message);
    }
    // Сначала новая связь, потом снятие «Разного»: при сбое посередине товар
    // окажется в двух местах, но не останется без категории.
    if (target.placeholderIds.length > 0) await removeLinks(admin, chunk, target.placeholderIds);
    return missing.length;
  });

  await ensurePrimary(admin, productIds, target.id);
  return added.reduce((sum, n) => sum + n, 0);
}

async function removeLinks(admin: Admin, productIds: string[], categoryIds: string[]) {
  const { error } = await admin
    .from("product_categories")
    .delete()
    .in("category_id", categoryIds)
    .in("product_id", productIds);
  if (error) throw new Error(error.message);
}

/** Снимает товары с категорий. Сами товары не трогает; если у товара остались
 * другие категории, одна из них становится основной. */
export async function detachProducts(admin: Admin, productIds: string[], categoryIds: string[], preferredId?: string) {
  await inChunks(productIds, (chunk) => removeLinks(admin, chunk, categoryIds));
  await ensurePrimary(admin, productIds, preferredId);
}

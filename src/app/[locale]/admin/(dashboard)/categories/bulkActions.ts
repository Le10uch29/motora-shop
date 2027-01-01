"use server";

import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAction } from "@/lib/logs";
import type { Locale } from "@/i18n/locales";
import { getBulkProductIds } from "./bulkData";
import { bulkSearchParams, parseBulkFilters, type BulkFilters } from "./bulkFilters";
import { cleanIds, splitByOtherCategories } from "./linkPlan";
import {
  attachProducts,
  categoryWithChildren,
  detachProducts,
  errorText,
  linksOfProducts,
  productIdsIn,
  revalidateCategories,
} from "./links";

/** Id всех товаров, подходящих под поиск и фильтры, — для «выбрать все». */
export async function selectFoundProductsAction(
  locale: Locale,
  categoryId: string,
  rawFilters: BulkFilters
): Promise<{ ids: string[]; error: string | null }> {
  await requireAdmin(locale);
  try {
    // Фильтры пришли из браузера — проверяются тем же разбором, что и адрес.
    const filters = parseBulkFilters(bulkSearchParams(rawFilters));
    const scopeIds = await categoryWithChildren(createAdminClient(), categoryId);
    return { ids: await getBulkProductIds(filters, scopeIds), error: null };
  } catch (error) {
    return { ids: [], error: errorText(error) };
  }
}

export async function addProductsToCategoryAction(
  locale: Locale,
  categoryId: string,
  rawProductIds: string[]
): Promise<{ count: number; error: string | null }> {
  const actor = await requireAdmin(locale);
  try {
    const count = await attachProducts(createAdminClient(), cleanIds(rawProductIds), categoryId);
    await logAction(actor, "update", "category", `Товаров добавлено в категорию: ${count}`, {
      entityId: categoryId,
    });
    return { count, error: null };
  } catch (error) {
    return { count: 0, error: errorText(error) };
  } finally {
    // И при ошибке тоже: часть порций могла успеть записаться.
    revalidateCategories(locale);
  }
}

/** Снимает товары с категории (с верхней — и со всех её подкатегорий). Сами
 * товары остаются в каталоге. */
export async function removeProductsFromCategoryAction(
  locale: Locale,
  categoryId: string,
  rawProductIds: string[]
): Promise<{ count: number; error: string | null }> {
  const actor = await requireAdmin(locale);
  const productIds = cleanIds(rawProductIds);
  try {
    const admin = createAdminClient();
    await detachProducts(admin, productIds, await categoryWithChildren(admin, categoryId));
    await logAction(actor, "update", "category", `Товаров снято с категории: ${productIds.length}`, {
      entityId: categoryId,
    });
    return { count: productIds.length, error: null };
  } catch (error) {
    return { count: 0, error: errorText(error) };
  } finally {
    revalidateCategories(locale);
  }
}

/** Сколько товаров исчезнет, если удалить категорию вместе с ними, и сколько
 * останется, потому что лежит и в других категориях. */
export async function previewCategoryProductsAction(
  locale: Locale,
  categoryId: string
): Promise<{ doomed: number; kept: number; error: string | null }> {
  await requireAdmin(locale);
  try {
    const admin = createAdminClient();
    const categoryIds = await categoryWithChildren(admin, categoryId);
    const links = await linksOfProducts(admin, await productIdsIn(admin, categoryIds));
    const { doomed, kept } = splitByOtherCategories(links, categoryIds);
    return { doomed: doomed.length, kept: kept.length, error: null };
  } catch (error) {
    return { doomed: 0, kept: 0, error: errorText(error) };
  }
}

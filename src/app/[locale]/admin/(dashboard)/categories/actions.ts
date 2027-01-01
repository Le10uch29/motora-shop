"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAction } from "@/lib/logs";
import { PRODUCTS_CACHE_TAG } from "@/lib/productFilterMeta";
import { slugify, uniqueSlug } from "@/lib/slug";
import { isLocale, type Locale } from "@/i18n/locales";
import type { LocalizedText } from "@/lib/products";
import { splitByOtherCategories } from "./linkPlan";
import {
  attachProducts,
  categoryWithChildren,
  detachProducts,
  ensurePrimary,
  errorText,
  inChunks,
  linksOfProducts,
  productIdsIn,
  resolveTarget,
  revalidateCategories,
} from "./links";

export type CategoryActionState = { error: string | null };

function readLocale(formData: FormData): Locale {
  const raw = String(formData.get("locale") ?? "");
  if (!isLocale(raw)) throw new Error("Missing/invalid locale in form submission");
  return raw;
}

function readLocalized(formData: FormData, prefix: string): LocalizedText | null {
  const ru = String(formData.get(`${prefix}Ru`) ?? "").trim();
  const az = String(formData.get(`${prefix}Az`) ?? "").trim();
  const ka = String(formData.get(`${prefix}Ka`) ?? "").trim();
  if (!ru && !az && !ka) return null;
  // A language left blank falls back to whichever one was filled in, so a
  // category never shows up nameless in one of the three shop languages.
  const any = ru || az || ka;
  return { ru: ru || any, az: az || any, ka: ka || any };
}

/** Category photos live in the same bucket as product and brand images, under
 * their own prefix — same upload path, no second storage system. */
async function uploadImage(
  admin: ReturnType<typeof createAdminClient>,
  file: FormDataEntryValue | null
): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  const ext = file.name.split(".").pop() || "jpg";
  const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await admin.storage.from("product-media").upload(path, file, {
    contentType: file.type || "image/jpeg",
    upsert: true,
  });
  if (error) throw new Error(error.message);
  return admin.storage.from("product-media").getPublicUrl(path).data.publicUrl;
}

async function takenSlugs(admin: ReturnType<typeof createAdminClient>, exceptId?: string) {
  const { data } = await admin.from("categories").select("id, slug");
  return (data ?? []).filter((row) => row.id !== exceptId).map((row) => row.slug);
}

type CategoryFields = {
  name: LocalizedText;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  description: LocalizedText | null;
  metaTitle: LocalizedText | null;
  metaDescription: LocalizedText | null;
};

function readFields(formData: FormData): CategoryFields | null {
  const name = readLocalized(formData, "name");
  if (!name) return null;
  const sortOrderRaw = String(formData.get("sortOrder") ?? "").trim();
  return {
    name,
    // An empty slug is made from the name; a typed one is still normalized, so
    // nothing but lowercase latin and dashes can reach the URL.
    slug: slugify(String(formData.get("slug") ?? "").trim() || name.ru),
    sortOrder: Number(sortOrderRaw) || 0,
    isActive: formData.get("isActive") === "on",
    description: readLocalized(formData, "description"),
    metaTitle: readLocalized(formData, "metaTitle"),
    metaDescription: readLocalized(formData, "metaDescription"),
  };
}

function toRow(fields: CategoryFields) {
  return {
    name: fields.name,
    slug: fields.slug,
    sort_order: fields.sortOrder,
    is_active: fields.isActive,
    description: fields.description,
    meta_title: fields.metaTitle,
    meta_description: fields.metaDescription,
  };
}

export async function createCategoryAction(
  prevState: CategoryActionState,
  formData: FormData
): Promise<CategoryActionState> {
  const locale = readLocale(formData);
  const actor = await requireAdmin(locale);

  const fields = readFields(formData);
  if (!fields) return { error: "missing_fields" };
  if (!fields.slug) return { error: "slug_required" };

  const parentIdRaw = String(formData.get("parentId") ?? "").trim();
  const admin = createAdminClient();

  let imageUrl: string | null = null;
  try {
    imageUrl = await uploadImage(admin, formData.get("image"));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "upload_failed" };
  }

  const { error } = await admin.from("categories").insert({
    ...toRow(fields),
    slug: uniqueSlug(fields.slug, await takenSlugs(admin)),
    parent_id: parentIdRaw || null,
    image_url: imageUrl,
  });
  if (error) return { error: error.message };

  await logAction(actor, "create", "category", fields.name.ru);
  revalidateCategories(locale);
  return { error: null };
}

export async function updateCategoryAction(
  prevState: CategoryActionState,
  formData: FormData
): Promise<CategoryActionState> {
  const locale = readLocale(formData);
  const actor = await requireAdmin(locale);

  const id = String(formData.get("id") ?? "").trim();
  const fields = readFields(formData);
  if (!id || !fields) return { error: "missing_fields" };
  if (!fields.slug) return { error: "slug_required" };

  const admin = createAdminClient();

  let imageUrl: string | null = null;
  try {
    imageUrl = await uploadImage(admin, formData.get("image"));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "upload_failed" };
  }

  const { error } = await admin
    .from("categories")
    .update({
      ...toRow(fields),
      slug: uniqueSlug(fields.slug, await takenSlugs(admin, id)),
      // A photo is only replaced when a new one was actually picked —
      // reopening the form and saving keeps the current one.
      ...(imageUrl ? { image_url: imageUrl } : {}),
    })
    .eq("id", id);
  if (error) return { error: error.message };

  await logAction(actor, "update", "category", fields.name.ru, { entityId: id });
  revalidateCategories(locale);
  return { error: null };
}

/**
 * Shows or hides a category on the storefront.
 *
 * Hiding takes the category out of the catalog sidebar, off the home page and
 * 404s its own page — but it touches nothing else: its products keep their
 * links, stay in the shop and are still found through search and "Все
 * товары". It's the section that disappears, not the goods.
 */
export async function setCategoryActiveAction(
  locale: Locale,
  id: string,
  isActive: boolean
): Promise<{ error: string | null }> {
  const actor = await requireAdmin(locale);
  const admin = createAdminClient();

  const { data: category, error } = await admin
    .from("categories")
    .update({ is_active: isActive })
    .eq("id", id)
    .select("name")
    .single();
  if (error) return { error: error.message };

  await logAction(actor, "update", "category", category?.name?.ru ?? id, {
    entityId: id,
    details: { isActive },
  });
  revalidateCategories(locale);
  return { error: null };
}

/** What to do with the products of a category being deleted: leave them with
 * no category, move them to another one, or delete them along with it. */
export type DeleteCategoryMode = "uncategorize" | "move" | "delete_products";

/**
 * Deletes a category (and, for a top-level one, its subcategories with it).
 *
 * "uncategorize" drops the links and leaves the products with no category, so
 * they stay in the shop and show up under "Все товары". "move" re-files them
 * under another category first. `on delete cascade` only ever reaches the link
 * rows, never a product.
 *
 * "delete_products" is the only mode that removes products, and only those
 * filed nowhere else: a product that is also in another category keeps living
 * there. `expectedDoomed` is the number the admin was shown and agreed to — if
 * the category has changed since, nothing is deleted.
 */
export async function deleteCategoryAction(
  locale: Locale,
  id: string,
  label: string,
  mode: DeleteCategoryMode,
  options: { targetCategoryId?: string; expectedDoomed?: number } = {}
): Promise<{ error: string | null }> {
  const actor = await requireAdmin(locale);
  const admin = createAdminClient();
  let deletedProducts = 0;

  try {
    const doomedCategoryIds = await categoryWithChildren(admin, id);
    const productIds = await productIdsIn(admin, doomedCategoryIds);

    if (mode === "move") {
      const { targetCategoryId } = options;
      if (!targetCategoryId) return { error: "missing_target" };
      if (doomedCategoryIds.includes(targetCategoryId)) return { error: "target_inside_deleted" };
      await attachProducts(admin, productIds, targetCategoryId);
    }

    let survivors = productIds;
    if (mode === "delete_products") {
      const { doomed, kept } = splitByOtherCategories(
        await linksOfProducts(admin, productIds),
        doomedCategoryIds
      );
      if (doomed.length !== options.expectedDoomed) return { error: "products_changed" };
      // Товары — до категории: если удаление оборвётся, оставшиеся по-прежнему
      // лежат в ней, и его можно просто повторить.
      await inChunks(doomed, async (chunk) => {
        const { error, count } = await admin
          .from("products")
          .delete({ count: "exact" })
          .in("id", chunk);
        if (error) throw new Error(error.message);
        deletedProducts += count ?? 0;
      });
      survivors = kept;
    }

    const { error } = await admin.from("categories").delete().eq("id", id);
    if (error) throw new Error(error.message);
    // Удалённая категория могла быть основной у товара из нескольких категорий.
    await ensurePrimary(admin, survivors);

    await logAction(actor, "delete", "category", label, {
      entityId: id,
      details: { mode, ...(mode === "delete_products" ? { deletedProducts } : {}) },
    });
    return { error: null };
  } catch (error) {
    // Часть товаров уже могла удалиться — в журнале это должно остаться.
    if (deletedProducts > 0) {
      await logAction(actor, "delete", "product", `Удалено вместе с категорией «${label}»: ${deletedProducts}`, {
        details: { categoryId: id, interrupted: true },
      });
    }
    return { error: errorText(error) };
  } finally {
    revalidateCategories(locale);
    if (mode === "delete_products") {
      updateTag(PRODUCTS_CACHE_TAG);
      revalidatePath(`/${locale}/admin/products`);
    }
  }
}

/**
 * Moves a product from one category to another. The product itself is
 * untouched — only the link moves, and it keeps being the primary one if it was.
 */
export async function moveProductAction(
  locale: Locale,
  productId: string,
  fromCategoryId: string,
  requestedCategoryId: string
): Promise<{ error: string | null }> {
  const actor = await requireAdmin(locale);
  const admin = createAdminClient();
  try {
    const { id: toCategoryId } = await resolveTarget(admin, requestedCategoryId);
    if (fromCategoryId === toCategoryId) return { error: null };

    await attachProducts(admin, [productId], toCategoryId);
    await detachProducts(admin, [productId], [fromCategoryId], toCategoryId);

    await logAction(actor, "update", "category", "Товар перемещён между категориями", {
      entityId: toCategoryId,
      details: { productId, from: fromCategoryId, to: toCategoryId },
    });
    return { error: null };
  } catch (error) {
    return { error: errorText(error) };
  } finally {
    revalidateCategories(locale);
  }
}

/** Unlinks a product from a category. The product stays in the catalog; with
 * no categories left it simply shows up under "Все товары". */
export async function detachProductAction(
  locale: Locale,
  productId: string,
  categoryId: string
): Promise<{ error: string | null }> {
  const actor = await requireAdmin(locale);
  try {
    await detachProducts(createAdminClient(), [productId], [categoryId]);
    await logAction(actor, "update", "category", "Товар убран из категории", {
      entityId: categoryId,
      details: { productId },
    });
    return { error: null };
  } catch (error) {
    return { error: errorText(error) };
  } finally {
    revalidateCategories(locale);
  }
}

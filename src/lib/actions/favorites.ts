"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthIdentity } from "@/lib/supabase/authUsers";
import { readAllPages } from "@/lib/supabase/paginate";
import type { RestockMark } from "@/lib/restock";

/**
 * Избранное вошедшего пользователя (таблица favorites).
 *
 * Как и корзина, всё идёт его собственной сессией: политика own_favorites
 * пускает только к своим строкам, чужое избранное отсюда не прочитать.
 */

export type Favorite = RestockMark & { productId: string };
export type FavoritesSnapshot = {
  /** false — таблицы ещё нет (SQL не выполнен) или никто не вошёл: сердечки
   * не показываются. */
  available: boolean;
  /** Сначала недавние поступления, затем недавно добавленные. */
  items: Favorite[];
};

const NOT_AVAILABLE: FavoritesSnapshot = { available: false, items: [] };

export async function getFavoritesAction(): Promise<FavoritesSnapshot> {
  const supabase = await createClient();
  const user = await getAuthIdentity(supabase);
  if (!user) return NOT_AVAILABLE;

  let failed = false;
  const rows = await readAllPages(async (from, to) => {
    const { data, error } = await supabase
      .from("favorites")
      .select("product_id, restocked_at, restock_seen_at")
      .eq("user_id", user.id)
      .order("restocked_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("product_id")
      .range(from, to);
    if (error) failed = true;
    return { data };
  });
  if (failed) return NOT_AVAILABLE;

  return {
    available: true,
    items: rows.map((row) => ({
      productId: row.product_id,
      restockedAt: row.restocked_at,
      seenAt: row.restock_seen_at,
    })),
  };
}

export async function setFavoriteAction(
  productId: string,
  favorite: boolean
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const user = await getAuthIdentity(supabase);
  if (!user) return { error: "not_authenticated" };

  const { error } = favorite
    ? await supabase
        .from("favorites")
        .upsert(
          { user_id: user.id, product_id: productId },
          { onConflict: "user_id,product_id", ignoreDuplicates: true }
        )
    : await supabase.from("favorites").delete().eq("user_id", user.id).eq("product_id", productId);
  return { error: error?.message ?? null };
}

/** Отмечает увиденными поступления не позже `until` — самого свежего из тех,
 * что были на открытой странице. То, что пришло уже после её загрузки,
 * покупатель не видел, и оно остаётся новым. */
export async function markRestocksSeenAction(until: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const user = await getAuthIdentity(supabase);
  if (!user) return { error: "not_authenticated" };

  const { error } = await supabase
    .from("favorites")
    .update({ restock_seen_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("restock_seen_at", null)
    .lte("restocked_at", until);
  return { error: error?.message ?? null };
}

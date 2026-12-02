import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Цена, поставленная сотрудником при заказе вместо покупателя.
 *
 * Пишется туда же, куда и ручная скидка в карточке заказа, — в
 * orders.discounted_price: цена каталога на момент заказа остаётся в
 * price_at_order (её ставит триггер, подделать её нельзя), а инвойс, итоги и
 * история покупателя берут discounted_price, если он есть. Так новая цена
 * видна везде, а исходная не теряется.
 */

/** Больше этой цены за штуку — явная опечатка (лишние нули). */
const MAX_PRICE = 1_000_000;

/** Цена из запроса: число от 0 до MAX_PRICE, два знака после запятой.
 * Всё прочее (пусто, текст, отрицательное) — «цену не меняли». */
export function normalizePrice(value: unknown): number | null {
  const price = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) return null;
  return Math.round(price * 100) / 100;
}

/** Цены по товарам из позиций заказа; товары без своей цены не попадают. */
export function priceOverridesOf(items: { productId: string; price?: number | null }[]): Map<string, number> {
  const overrides = new Map<string, number>();
  for (const item of items) {
    const price = normalizePrice(item.price);
    if (price !== null) overrides.set(item.productId, price);
  }
  return overrides;
}

/**
 * Ставит цены строкам заказа после того, как строки созданы (цену каталога
 * в price_at_order проставил триггер). Цена, равная цене каталога, —
 * не правка: discounted_price тогда очищается.
 *
 * Возвращает, что поменялось, — для журнала.
 */
export async function applyPriceOverrides(
  admin: SupabaseClient,
  orderNumber: number,
  overrides: Map<string, number>
): Promise<{ error: string | null; changed: { productId: string; before: number; after: number }[] }> {
  if (overrides.size === 0) return { error: null, changed: [] };

  const { data: lines, error } = await admin
    .from("orders")
    .select("id, product_id, price_at_order, status")
    .eq("order_number", orderNumber)
    .in("product_id", [...overrides.keys()]);
  if (error) return { error: error.message, changed: [] };

  const changed: { productId: string; before: number; after: number }[] = [];
  for (const line of (lines ?? []).filter((row) => row.status !== "cancelled")) {
    const price = overrides.get(line.product_id);
    if (price === undefined) continue;
    const catalog = Number(line.price_at_order);
    const discounted = price === catalog ? null : price;
    const { error: updateError } = await admin
      .from("orders")
      .update({ discounted_price: discounted })
      .eq("id", line.id);
    if (updateError) return { error: updateError.message, changed };
    if (discounted !== null) changed.push({ productId: line.product_id, before: catalog, after: price });
  }
  return { error: null, changed };
}

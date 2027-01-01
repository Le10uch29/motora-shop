/** Решения о связях «товар — категория» без обращений к базе: что добавить,
 * что убрать, какая категория станет основной. Запросы — в links.ts. */

export type ProductLink = {
  id: string;
  product_id: string;
  category_id: string;
  is_primary: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Список id приходит из браузера: лишнее отбрасывается, повторы — тоже. */
export function cleanIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return Array.from(new Set(ids.filter((id): id is string => typeof id === "string" && UUID.test(id))));
}

/** Какие из товаров ещё не лежат в категории — только им нужна новая связь. */
export function productsToLink(links: ProductLink[], productIds: string[], categoryId: string): string[] {
  const here = new Set(links.filter((l) => l.category_id === categoryId).map((l) => l.product_id));
  return productIds.filter((id) => !here.has(id));
}

/** Связи, которые надо сделать основными, чтобы у каждого товара с категориями
 * была ровно одна основная. Если есть выбор — берётся `preferredId` (категория,
 * куда товар только что положили), иначе самая ранняя связь. */
export function linksToPromote(links: ProductLink[], preferredId?: string): string[] {
  const byProduct = new Map<string, ProductLink[]>();
  for (const link of links) {
    byProduct.set(link.product_id, [...(byProduct.get(link.product_id) ?? []), link]);
  }
  return Array.from(byProduct.values())
    .filter((own) => !own.some((link) => link.is_primary))
    .map((own) => (own.find((link) => link.category_id === preferredId) ?? own[0]).id);
}

/** Делит товары удаляемой категории: `doomed` лежат только в ней (или в её
 * подкатегориях), `kept` есть и в других категориях — их удалять нельзя. */
export function splitByOtherCategories(
  links: ProductLink[],
  doomedCategoryIds: string[]
): { doomed: string[]; kept: string[] } {
  const doomedCategories = new Set(doomedCategoryIds);
  const inside = new Set<string>();
  const outside = new Set<string>();
  for (const link of links) {
    (doomedCategories.has(link.category_id) ? inside : outside).add(link.product_id);
  }
  const ids = Array.from(inside);
  return {
    doomed: ids.filter((id) => !outside.has(id)),
    kept: ids.filter((id) => outside.has(id)),
  };
}

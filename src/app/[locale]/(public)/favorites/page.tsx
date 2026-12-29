import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale } from "@/i18n/locales";
import { getDictionary } from "@/i18n/getDictionary";
import { getFavoritesAction } from "@/lib/actions/favorites";
import { getCatalogBrands } from "@/lib/brands";
import { getProductsByIds } from "@/lib/products";
import { isNewArrival } from "@/lib/restock";
import Breadcrumbs from "@/components/Breadcrumbs";
import FavoritesView from "@/components/FavoritesView";
import ProductCard from "@/components/ProductCard";

export async function generateMetadata({ params }: PageProps<"/[locale]/favorites">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = await getDictionary(locale);
  return { title: `${dict.favorites.title} — Araz Motors` };
}

/** «Избранное» — товары, за поступлением которых следит покупатель. */
export default async function FavoritesPage({ params }: PageProps<"/[locale]/favorites">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [dict, brands, { items }] = await Promise.all([
    getDictionary(locale),
    getCatalogBrands(),
    getFavoritesAction(),
  ]);
  const products = await getProductsByIds(items.map((item) => item.productId));
  const newIds = new Set(items.filter((item) => isNewArrival(item)).map((item) => item.productId));

  return (
    <main className="mx-auto flex w-full max-w-[120rem] flex-1 flex-col gap-6 px-2 py-10">
      <Breadcrumbs
        locale={locale}
        labels={{ home: dict.catalog.breadcrumbHome, back: dict.catalog.backButton }}
        items={[{ label: dict.favorites.title }]}
      />
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          {dict.favorites.title}
        </h1>
        {products.length > 0 && <p className="text-sm text-zinc-500">{dict.favorites.hint}</p>}
      </div>
      <FavoritesView
        cards={products.map((product) => ({
          productId: product.id,
          card: (
            <ProductCard
              product={product}
              locale={locale}
              dict={dict}
              brands={brands}
              isNew={newIds.has(product.id)}
            />
          ),
        }))}
        // Список отсортирован по поступлению: самое свежее — первым.
        newestRestock={items[0]?.restockedAt ?? null}
        catalogHref={`/${locale}/catalog`}
        labels={{
          emptyTitle: dict.favorites.emptyTitle,
          emptyText: dict.favorites.emptyText,
          goToCatalog: dict.favorites.goToCatalog,
          removeButton: dict.favorites.removeButton,
        }}
      />
    </main>
  );
}

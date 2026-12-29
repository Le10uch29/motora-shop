import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getProductBySlug, discountPercent, t } from "@/lib/products";
import { formatGel } from "@/lib/currency";
import { getBrandBySlug } from "@/lib/brands";
import { primaryCategoryByProduct } from "@/lib/categories";
import { isLocale } from "@/i18n/locales";
import { getDictionary } from "@/i18n/getDictionary";
import ProductGallery from "@/components/ProductGallery";
import BrandLogo from "@/components/BrandLogo";
import AddToCartButton from "@/components/AddToCartButton";
import FavoriteButton from "@/components/FavoriteButton";
import FitmentList from "@/components/FitmentList";
import Breadcrumbs from "@/components/Breadcrumbs";
import OemCodeList from "@/components/OemCodeList";
import { oemCodes, primaryOem } from "@/lib/oem";

// Без generateStaticParams: каталог закрыт, страницу товара нельзя собрать
// заранее без вошедшего пользователя — она рендерится по запросу.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/catalog/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const product = await getProductBySlug(slug);
  return { title: product ? `${t(product.name, locale)} — Araz Motors` : "Araz Motors" };
}

export default async function ProductPage({
  params,
}: PageProps<"/[locale]/catalog/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const dict = await getDictionary(locale);
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const [brand, filings] = await Promise.all([
    getBrandBySlug(product.brand),
    primaryCategoryByProduct([product.id]),
  ]);
  const filing = filings[product.id];
  const percent = discountPercent(product);

  return (
    <main className="mx-auto flex w-full max-w-[120rem] flex-1 flex-col gap-8 px-2 py-10">
      {/* Главная → Каталог → Категория → Подкатегория → Товар. Категории в
          крошках нет, пока товар никуда не отнесён. */}
      <Breadcrumbs
        locale={locale}
        labels={{ home: dict.catalog.breadcrumbHome, back: dict.catalog.backButton }}
        items={[
          { label: dict.product.breadcrumbCatalog, href: `/${locale}/catalog` },
          ...(filing?.parent
            ? [
                {
                  label: filing.parent.name[locale] || filing.parent.name.ru,
                  href: `/${locale}/catalog/category/${filing.parent.slug}`,
                },
              ]
            : []),
          ...(filing?.parent && !filing.category.isDefault
            ? [
                {
                  label: filing.category.name[locale] || filing.category.name.ru,
                  href: `/${locale}/catalog/category/${filing.parent.slug}/${filing.category.slug}`,
                },
              ]
            : []),
          { label: t(product.name, locale) },
        ]}
      />

      {/* Колонка с фото задана шириной, а не половиной экрана: при двух равных
          колонках снимок растягивался до ~685px и занимал пол-страницы, хотя
          это мелкая деталь. Ширина ограничена и на телефоне, чтобы фото не
          растягивалось на весь экран. */}
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[25rem_minmax(0,1fr)]">
        <div className="flex w-full max-w-[25rem] flex-col gap-4">
          <ProductGallery
            images={product.images}
            alt={t(product.name, locale)}
            overlay={
              <>
                <BrandLogo
                  logoUrl={brand?.badgeLogoUrl}
                  name={brand?.name ?? product.brand}
                  className="absolute left-2 top-2"
                />
                {product.badge && (
                  <span className="absolute bottom-2 right-2 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-medium text-white">
                    {t(product.badge, locale)}
                  </span>
                )}
                <FavoriteButton
                  productId={product.id}
                  labels={{ add: dict.favorites.addAria, remove: dict.favorites.removeAria }}
                  className="absolute right-2 top-2"
                />
              </>
            }
          />
          {/* Все OEM-коды детали, включая главный, — с копированием в один клик. */}
          <OemCodeList
            codes={oemCodes(product.originCode)}
            labels={{
              title: dict.product.originCodeLabel,
              copyCode: dict.product.copyCodeAria,
              copyAll: dict.product.copyAllCodesAria,
              copied: dict.product.copiedLabel,
            }}
          />
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="flex flex-wrap items-center gap-x-3 text-xs text-zinc-400">
                <span>
                  {dict.product.originCodeLabel}: {primaryOem(product.originCode) || "—"}
                </span>
                <span>
                  {dict.product.productCodeLabel}: {product.productCode ?? "—"}
                </span>
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              {t(product.name, locale)}
            </h1>
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold text-zinc-900 dark:text-zinc-50">
                {formatGel(product.price, locale)}
              </span>
              {product.oldPrice && (
                <span className="text-lg text-zinc-400 line-through">
                  {formatGel(product.oldPrice, locale)}
                </span>
              )}
              {percent !== undefined && (
                <span className="rounded-full bg-red-600 px-2.5 py-1 text-sm font-semibold text-white">
                  −{percent}%
                </span>
              )}
            </div>
          </div>

          <p className="text-zinc-600 dark:text-zinc-400">{t(product.description, locale)}</p>

          {/* Только «в наличии / под заказ» — сколько штук на складе,
              покупателю не показываем. */}
          <p
            className={
              product.stock > 0
                ? "text-sm font-medium text-emerald-600"
                : "text-sm font-medium text-zinc-500"
            }
          >
            {product.stock > 0 ? dict.product.inStock : dict.product.onOrder}
          </p>

          <AddToCartButton
            productId={product.id}
            inStock={product.stock > 0}
            stock={product.stock}
            labels={{
              addToCart: dict.product.addToCart,
              onOrder: dict.product.onOrder,
              added: dict.product.added,
              quantityLabel: dict.product.quantityLabel,
              quantityDecreaseAria: dict.product.quantityDecreaseAria,
              quantityIncreaseAria: dict.product.quantityIncreaseAria,
            }}
          />

          <FitmentList
            fitments={product.fitments}
            locale={locale}
            labels={{
              make: dict.product.makeLabel,
              model: dict.product.modelLabel,
              year: dict.product.yearLabel,
              engine: dict.product.engineLabel,
            }}
            className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
          />

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs uppercase tracking-wide text-zinc-500">
                {dict.product.brandLabel}
              </dt>
              <dd className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                {brand?.name ?? product.brand}
              </dd>
            </div>
            {product.specs.map((spec) => (
              <div key={t(spec.label, locale)} className="flex flex-col gap-0.5">
                <dt className="text-xs uppercase tracking-wide text-zinc-500">
                  {t(spec.label, locale)}
                </dt>
                <dd className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                  {t(spec.value, locale)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </main>
  );
}

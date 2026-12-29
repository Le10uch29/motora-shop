import Link from "next/link";
import type { ReactNode } from "react";
import { t, discountPercent, type Product } from "@/lib/products";
import { formatGel } from "@/lib/currency";
import type { Locale } from "@/i18n/locales";
import type { Dictionary } from "@/i18n/dictionary";
import type { Brand } from "@/lib/brands";
import ProductVisual from "@/components/ProductVisual";
import BrandLogo from "@/components/BrandLogo";
import ProductCardAddToCart from "@/components/ProductCardAddToCart";
import FavoriteButton from "@/components/FavoriteButton";
import FitmentList from "@/components/FitmentList";
import { primaryOem } from "@/lib/oem";

export default function ProductCard({
  product,
  locale,
  dict,
  brands = [],
  isNew = false,
}: {
  product: Product;
  locale: Locale;
  dict: Dictionary;
  brands?: Brand[];
  /** Метка «NEW» — товар пополнился (страница избранного). */
  isNew?: boolean;
}) {
  const brand = brands.find((b) => b.slug === product.brand);
  const percent = discountPercent(product);
  // Закончившийся товар виден, но не кликабелен: серый, со штампом, без
  // ссылки на страницу и без кнопки «в корзину».
  const soldOut = product.stock <= 0;

  return (
    // Hover is tracked on this wrapper, which never moves: were it on the card
    // itself, a cursor near the bottom/left edge would lose the card as it
    // slides away, and the card would twitch back and forth. Tailwind's
    // translate-* sets the CSS `translate` property, so that's what's animated.
    // Карточка на 10% уже своей ячейки и выровнена по центру: при полной
    // ширине они выходили крупнее, чем нужно для мелкой детали.
    <div className={`relative mx-auto flex w-[90%] ${soldOut ? "" : "group"}`}>
      <div
        aria-disabled={soldOut || undefined}
        className={`flex flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-md shadow-black/5 dark:border-zinc-800 dark:bg-zinc-900 ${
          soldOut
            ? "cursor-not-allowed select-none opacity-60 grayscale"
            : "transition-[translate,box-shadow] duration-300 ease-in-out group-hover:translate-x-[5px] group-hover:-translate-y-[5px] group-hover:shadow-lg group-hover:shadow-black/10 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
        }`}
      >
        <CardBody
          soldOut={soldOut}
          href={`/${locale}/catalog/${product.slug}`}
          className="flex flex-1 flex-col"
        >
          <div className="relative">
            {product.images?.[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.images[0]}
                alt={t(product.name, locale)}
                className="aspect-[4/3] w-full object-fill"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <ProductVisual className="aspect-[4/3] w-full" />
            )}
            <BrandLogo
              logoUrl={brand?.badgeLogoUrl}
              name={brand?.name ?? product.brand}
              className="absolute left-3 top-3"
            />
            {product.badge && (
              <span className="absolute bottom-3 right-3 rounded-full bg-black/80 px-2.5 py-1 text-xs font-medium text-white">
                {t(product.badge, locale)}
              </span>
            )}
            {isNew && (
              <span className="absolute bottom-3 left-3 rounded-full bg-red-600 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white shadow">
                {dict.favorites.newBadge}
              </span>
            )}
            {soldOut && (
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-md border-2 border-red-600 bg-white/90 px-3 py-1 text-sm font-extrabold uppercase tracking-wider text-red-600 dark:bg-zinc-900/90">
                {dict.product.soldOut}
              </span>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-2 p-4 pb-0">
            {(product.originCode || product.productCode) && (
              <div className="flex flex-col gap-0.5">
                {product.originCode && (
                  <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                    {dict.product.originCodeCardLabel}: {primaryOem(product.originCode)}
                  </span>
                )}
                {product.productCode && (
                  <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                    {brand?.initials
                      ? `${brand.initials}-${product.productCode}`
                      : product.productCode}
                  </span>
                )}
              </div>
            )}
            <h3 className="font-semibold text-zinc-900 group-hover:text-orange-600 dark:text-zinc-50">
              {t(product.name, locale)}
            </h3>
            <FitmentList
              fitments={product.fitments}
              locale={locale}
              labels={{
                make: dict.product.makeLabel,
                model: dict.product.modelLabel,
                year: dict.product.yearLabel,
              }}
              className="text-sm"
            />
            <div className="mt-auto flex flex-col gap-0.5 pt-2">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                  {formatGel(product.price, locale)}
                </span>
                {product.oldPrice && (
                  <span className="text-sm text-zinc-400 line-through">
                    {formatGel(product.oldPrice, locale)}
                  </span>
                )}
                {percent !== undefined && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                    −{percent}%
                  </span>
                )}
              </div>
            </div>
          </div>
        </CardBody>
        <div className="p-4 pt-3">
          {product.stock > 0 ? (
            <ProductCardAddToCart
              productId={product.id}
              stock={product.stock}
              labels={{
                addToCart: dict.product.addToCart,
                added: dict.product.added,
                quantityLabel: dict.product.quantityLabel,
                quantityDecreaseAria: dict.product.quantityDecreaseAria,
                quantityIncreaseAria: dict.product.quantityIncreaseAria,
              }}
            />
          ) : (
            <span className="block rounded-full bg-zinc-100 px-3 py-1.5 text-center text-xs font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              {dict.product.soldOut}
            </span>
          )}
        </div>
      </div>
      {/* Рядом с карточкой, а не внутри: карточка закончившегося товара серая и
          неактивная, а следить нужно именно за такими. Сдвиг при наведении
          повторяет сдвиг карточки. */}
      <FavoriteButton
        productId={product.id}
        labels={{ add: dict.favorites.addAria, remove: dict.favorites.removeAria }}
        className="absolute right-3 top-3 group-hover:translate-x-[5px] group-hover:-translate-y-[5px] motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
      />
    </div>
  );
}

/** Ссылка на страницу товара — или просто блок, если товар закончился. */
function CardBody({
  soldOut,
  href,
  className,
  children,
}: {
  soldOut: boolean;
  href: string;
  className: string;
  children: ReactNode;
}) {
  if (soldOut) return <div className={className}>{children}</div>;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

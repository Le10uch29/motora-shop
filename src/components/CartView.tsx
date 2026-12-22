"use client";

import { formatDate } from "@/lib/dateFormat";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useCart } from "@/context/CartContext";
import { useConfirm } from "@/context/ConfirmContext";
import { placeOrderAction } from "@/app/[locale]/(public)/cart/actions";
// Только тип: lib/products читает базу сессией пользователя (next/headers),
// и его функции в браузерный код не попадают.
import type { CartProductSummary } from "@/lib/products";
import { formatGel } from "@/lib/currency";
import { productImageUrl } from "@/lib/productImageUrl";
import type { Locale } from "@/i18n/locales";
import type { Dictionary } from "@/i18n/dictionary";
import ProductVisual from "@/components/ProductVisual";
import QuantityField from "@/components/QuantityField";

const ORDER_ERROR_CODES = new Set(["empty_cart", "not_authenticated", "products_not_found"]);

// Known error codes get the friendly translated message; anything else is a
// raw DB error message, shown as-is so it's actually diagnosable.
function orderErrorText(code: string, dict: Dictionary["cart"]): string {
  if (code === "stock_changed") return dict.stockChanged;
  if (code === "nothing_selected") return dict.nothingSelected;
  if (code === "all_sold_out") return dict.allSoldOut;
  return ORDER_ERROR_CODES.has(code) ? dict.orderError : code;
}

export default function CartView({
  locale,
  dict,
  products,
  breadcrumbs,
}: {
  locale: Locale;
  dict: Dictionary["cart"];
  products: CartProductSummary[];
  /** Крошки с кнопкой «Назад». Приходят готовым элементом со страницы:
   * собрать их здесь нельзя — в dict.catalog есть функции, а они не
   * переживают границу сервер→клиент. */
  breadcrumbs?: ReactNode;
}) {
  const { items, ordered, loaded, setQuantity, removeItem, removeOrdered, clear, orderPlaced, markOrdered, reload } =
    useCart();
  const [orderError, setOrderError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirm = useConfirm();
  const router = useRouter();

  async function handleRemove(product: CartProductSummary) {
    const details = [product.productCode, product.name[locale]].filter(Boolean).join(" · ");
    if (await confirm({ message: dict.confirmRemoveItem, details, irreversible: false })) {
      removeItem(product.id);
    }
  }

  async function handleRemoveOrdered(id: string, product: CartProductSummary | undefined) {
    const details = product
      ? [product.productCode, product.name[locale]].filter(Boolean).join(" · ")
      : undefined;
    if (await confirm({ message: dict.confirmRemoveOrdered, details, irreversible: false })) {
      removeOrdered(id);
    }
  }

  async function handleClear() {
    if (await confirm({ message: dict.confirmClear, irreversible: false })) clear();
  }

  // Закончившийся товар остаётся в корзине — бесцветным, как в каталоге, и
  // без галочки: оформить его нельзя, но покупатель видит, что он у него
  // лежит, и закажет, когда товар снова появится. product.stock — уже
  // доступное: остаток минус занятое чужими неотправленными заказами.
  const rows = items
    .map((item) => ({
      item,
      product: products.find((p) => p.id === item.productId),
    }))
    .filter((row): row is { item: (typeof items)[number]; product: CartProductSummary } =>
      Boolean(row.product)
    );
  const orderableRows = rows.filter(({ product }) => product.stock > 0);

  // Какие товары оформить сейчас. Хранится, что СНЯТО, а не что отмечено:
  // новый товар в корзине сразу отмечен, и по умолчанию оформляется всё, что
  // есть в наличии. Неотмеченное остаётся в корзине до следующего раза.
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const selectedRows = orderableRows.filter(({ item }) => !deselected.has(item.productId));
  const allSelected = orderableRows.length > 0 && selectedRows.length === orderableRows.length;

  function toggleSelected(productId: string) {
    setDeselected((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function toggleAll() {
    setDeselected(allSelected ? new Set(orderableRows.map(({ item }) => item.productId)) : new Set());
  }

  const totalPrice = selectedRows.reduce((sum, { item, product }) => sum + product.price * item.quantity, 0);

  // Удалённый из магазина товар показать нечем — он убирается из корзины.
  // Закончившийся — нет: он остаётся и ждёт, пока появится снова. Пустой
  // список товаров значит, что каталог не прочитался, а не что всё удалено, —
  // тогда корзину не трогаем.
  useEffect(() => {
    if (!loaded || products.length === 0) return;
    for (const item of items) {
      if (!products.some((p) => p.id === item.productId)) removeItem(item.productId);
    }
  }, [loaded, items, products, removeItem]);

  function handleCheckout() {
    setOrderError(null);
    if (selectedRows.length === 0) {
      setOrderError(dict.nothingSelected);
      return;
    }
    const ids = selectedRows.map(({ item }) => item.productId);
    startTransition(async () => {
      const result = await placeOrderAction(ids);
      if (result.error) {
        setOrderError(orderErrorText(result.error, dict));
        // Количество в корзине уменьшено до доступного или товар закончился —
        // показываем, что есть сейчас.
        if (result.error === "stock_changed" || result.error === "all_sold_out") {
          reload();
          router.refresh();
        }
        return;
      }
      markOrdered();
      // Оставшиеся в корзине товары снова отмечены — их можно оформить
      // следующим заказом.
      setDeselected(new Set());
      // Новый заказ сразу появляется на странице «Мои заказы».
      router.refresh();
    });
  }

  if (!loaded) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-2 py-24 text-center">
        {breadcrumbs}
        <p className="text-zinc-500">{dict.loading}</p>
      </main>
    );
  }

  if (rows.length === 0 && ordered.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-2 py-24 text-center">
        {breadcrumbs}
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          {dict.emptyTitle}
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">{dict.emptyText}</p>
        <Link
          href={`/${locale}/catalog`}
          className="rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-500"
        >
          {dict.goToCatalog}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-2 py-10">
      {breadcrumbs}
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
        {dict.title}
      </h1>

      {orderPlaced && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
          {dict.orderPlacedNotice}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-zinc-500">
          {dict.emptyTitle}.{" "}
          <Link href={`/${locale}/catalog`} className="font-medium text-orange-600 hover:underline">
            {dict.goToCatalog}
          </Link>
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = selectedRows.length > 0 && !allSelected;
                }}
                onChange={toggleAll}
                className="h-4 w-4 rounded border-zinc-300 accent-orange-600"
              />
              {dict.selectAll}
            </label>
            <span className="text-sm text-zinc-500">
              {dict.selectedCount} {selectedRows.length} / {rows.length}
            </span>
          </div>
          <ul className="flex flex-col gap-4">
            {rows.map(({ item, product }) => {
              const soldOut = product.stock <= 0;
              const isSelected = !soldOut && !deselected.has(item.productId);
              return (
              <li
                key={item.productId}
                className={`flex items-center gap-4 rounded-xl border bg-white p-4 transition-colors dark:bg-zinc-900 ${
                  soldOut
                    ? "select-none border-zinc-200 opacity-60 grayscale dark:border-zinc-800"
                    : isSelected
                      ? "border-zinc-200 dark:border-zinc-800"
                      : "border-dashed border-zinc-300 opacity-60 dark:border-zinc-700"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={soldOut}
                  title={soldOut ? dict.soldOutHint : undefined}
                  onChange={() => toggleSelected(item.productId)}
                  aria-label={`${dict.selectItemAria}: ${product.name[locale]}`}
                  className="h-5 w-5 shrink-0 rounded border-zinc-300 accent-orange-600"
                />
                <Link
                  href={`/${locale}/catalog/${product.slug}`}
                  className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800"
                >
                  {product.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={productImageUrl(product.image, "thumb")}
                      alt=""
                      className="h-full w-full object-fill"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <ProductVisual className="h-full w-full" />
                  )}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link
                    href={`/${locale}/catalog/${product.slug}`}
                    className="font-semibold text-zinc-900 hover:text-orange-600 dark:text-zinc-50"
                  >
                    {product.name[locale]}
                  </Link>
                  {/* Код продукта виден прямо в строке, а не только в карточке:
                      названия деталей повторяются, и покупатель сверяет заказ
                      именно по коду. */}
                  {product.productCode && (
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {dict.productCodeLabel}: {product.productCode}
                    </span>
                  )}
                  <span className="text-sm text-zinc-500">{formatGel(product.price, locale)}</span>
                  {soldOut && (
                    <span className="flex flex-col gap-0.5">
                      <span className="w-fit -rotate-2 rounded-md border-2 border-red-600 px-2 py-0.5 text-xs font-extrabold uppercase tracking-wider text-red-600">
                        {dict.soldOut}
                      </span>
                      <span className="text-xs text-zinc-500">{dict.soldOutHint}</span>
                    </span>
                  )}
                </div>
                {soldOut ? (
                  <span className="w-28 text-center text-sm text-zinc-500">× {item.quantity}</span>
                ) : (
                <div className="flex flex-col items-center gap-1">
                  <QuantityField
                    value={item.quantity}
                    onChange={(next) => setQuantity(item.productId, next)}
                    // product.stock — уже доступное: остаток минус то, что
                    // занято чужими неотправленными заказами.
                    max={Math.max(product.stock, 1)}
                    labels={{
                      decreaseAria: dict.decreaseAria,
                      increaseAria: dict.increaseAria,
                      inputAria: dict.quantityLabel,
                    }}
                  />
                  {item.quantity > product.stock && (
                    <span className="text-xs text-amber-600">
                      {dict.availableOnly} {product.stock}
                    </span>
                  )}
                </div>
                )}
                {/* Закончившийся товар в сумму не входит — сумма зачёркнута. */}
                <span
                  className={`w-28 text-right font-semibold ${
                    soldOut ? "text-zinc-400 line-through" : "text-zinc-900 dark:text-zinc-50"
                  }`}
                >
                  {formatGel(product.price * item.quantity, locale)}
                </span>
                <button
                  type="button"
                  aria-label={dict.removeAria}
                  onClick={() => handleRemove(product)}
                  className="text-zinc-400 transition-colors hover:text-red-600"
                >
                  ✕
                </button>
              </li>
              );
            })}
          </ul>

          <div className="flex flex-col items-end gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
            <div className="flex items-baseline gap-3 text-lg">
              <span className="text-zinc-600 dark:text-zinc-400">{dict.total}</span>
              <span className="font-bold text-zinc-900 dark:text-zinc-50">
                {formatGel(totalPrice, locale)}
              </span>
            </div>
            {orderError && <p className="text-sm text-red-600">{orderError}</p>}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleClear}
                className="rounded-full border border-zinc-200 px-5 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:border-red-400 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                {dict.clear}
              </button>
              {/* Оформляются только отмеченные товары; после оформления
                  неотмеченные остаются и их можно оформить сразу же. */}
              <button
                type="button"
                onClick={handleCheckout}
                disabled={pending || selectedRows.length === 0}
                className="rounded-full bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-60"
              >
                {dict.checkout}
                {selectedRows.length < rows.length && ` (${selectedRows.length})`}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Уже заказанное — 3 дня, потом удаляется само (getCartAction). */}
      {ordered.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">{dict.orderedTitle}</h2>
            <p className="text-sm text-zinc-500">{dict.orderedHint}</p>
          </div>
          <ul className="flex flex-col gap-2">
            {ordered.map((entry) => {
              const product = products.find((p) => p.id === entry.productId);
              return (
                <li
                  key={entry.id}
                  className="flex items-center gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100 opacity-80 dark:bg-zinc-800">
                    {product?.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={productImageUrl(product.image, "thumb")}
                        alt=""
                        className="h-full w-full object-fill"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <ProductVisual className="h-full w-full" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">
                      {product ? product.name[locale] : "—"}
                    </span>
                    <span className="flex flex-wrap gap-x-3 text-xs text-zinc-500">
                      {product?.productCode && <span className="font-mono">{product.productCode}</span>}
                      <span>× {entry.quantity}</span>
                      {entry.orderNumber && (
                        <span>
                          {dict.orderNumberLabel}
                          {entry.orderNumber}
                        </span>
                      )}
                      <span>{formatDate(entry.orderedAt, locale)}</span>
                    </span>
                  </div>
                  <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-500">
                    {dict.orderPlaced}
                  </span>
                  <button
                    type="button"
                    aria-label={dict.removeAria}
                    onClick={() => handleRemoveOrdered(entry.id, product)}
                    className="text-zinc-400 transition-colors hover:text-red-600"
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}

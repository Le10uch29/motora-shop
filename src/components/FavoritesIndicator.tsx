"use client";

import Link from "next/link";
import HeartIcon from "@/components/HeartIcon";
import { useFavorites } from "@/context/FavoritesContext";
import type { Locale } from "@/i18n/locales";

/** Сердечко в шапке рядом с корзиной. Число — сколько товаров из избранного
 * пополнились с прошлого просмотра, а не сколько их всего. */
export default function FavoritesIndicator({
  locale,
  ariaLabel,
  newArrivalsLabel,
}: {
  locale: Locale;
  ariaLabel: string;
  newArrivalsLabel: string;
}) {
  const { available, unseenCount } = useFavorites();
  if (!available) return null;

  return (
    <Link
      href={`/${locale}/favorites`}
      className="relative flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-zinc-700 dark:text-zinc-200"
      aria-label={unseenCount > 0 ? `${ariaLabel}. ${newArrivalsLabel}: ${unseenCount}` : ariaLabel}
    >
      <HeartIcon className="h-4 w-4" />
      {unseenCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold text-white">
          {unseenCount}
        </span>
      )}
    </Link>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFavorites } from "@/context/FavoritesContext";

export type FavoriteCard = { productId: string; card: ReactNode };

/**
 * Список избранного. Карточки рисует сервер, а здесь — удаление и отметка о
 * просмотре. Отмечает именно браузер: сервер может отрисовать страницу и при
 * предзагрузке ссылки, когда покупатель её ещё не открыл.
 */
export default function FavoritesView({
  cards,
  newestRestock,
  catalogHref,
  labels,
}: {
  cards: FavoriteCard[];
  /** Самое свежее поступление на странице, или null, если их не было. */
  newestRestock: string | null;
  catalogHref: string;
  labels: { emptyTitle: string; emptyText: string; goToCatalog: string; removeButton: string };
}) {
  const { favoriteIds, toggle, openedPage } = useFavorites();
  const router = useRouter();
  const [synced, setSynced] = useState(false);
  const refreshedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void openedPage(newestRestock).then(() => {
      if (!cancelled) setSynced(true);
    });
    return () => {
      cancelled = true;
    };
  }, [newestRestock, openedPage]);

  // Сердечко нажали и сразу открыли избранное: страница могла отрисоваться
  // раньше, чем товар записался, — тогда один раз перечитываем её.
  const missesCard = synced && favoriteIds.size > cards.length;
  useEffect(() => {
    if (!missesCard || refreshedRef.current) return;
    refreshedRef.current = true;
    router.refresh();
  }, [missesCard, router]);

  // До сверки с сервером показываем всё, что он прислал; после неё удалённое
  // (кнопкой или сердечком) исчезает сразу.
  const visible = synced ? cards.filter((item) => favoriteIds.has(item.productId)) : cards;

  if (visible.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{labels.emptyTitle}</p>
        <p className="max-w-md text-zinc-600 dark:text-zinc-400">{labels.emptyText}</p>
        <Link
          href={catalogHref}
          className="mt-2 rounded-full bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
        >
          {labels.goToCatalog}
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
      {visible.map(({ productId, card }) => (
        <li key={productId} className="flex flex-col gap-2">
          <div className="flex flex-1">{card}</div>
          <button
            type="button"
            onClick={() => toggle(productId)}
            className="mx-auto w-[90%] rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-500 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
          >
            {labels.removeButton}
          </button>
        </li>
      ))}
    </ul>
  );
}

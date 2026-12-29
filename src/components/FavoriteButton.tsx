"use client";

import HeartIcon from "@/components/HeartIcon";
import { useFavorites } from "@/context/FavoritesContext";

/** Сердечко на товаре: добавить в избранное или убрать из него. Кнопка — само
 * сердечко, без круга; белая заливка держит его видимым на любом фото. */
export default function FavoriteButton({
  productId,
  labels,
  className = "",
}: {
  productId: string;
  labels: { add: string; remove: string };
  className?: string;
}) {
  const { available, favoriteIds, toggle } = useFavorites();
  if (!available) return null;

  const favorite = favoriteIds.has(productId);

  return (
    <button
      type="button"
      onClick={() => toggle(productId)}
      aria-pressed={favorite}
      aria-label={labels.add}
      title={favorite ? labels.remove : labels.add}
      className={`group/heart h-10 w-10 bg-transparent transition-[translate] duration-300 ease-in-out ${className}`}
    >
      <HeartIcon
        className={`h-full w-full stroke-1 drop-shadow-sm transition-[fill,stroke,scale] duration-200 group-hover/heart:scale-110 motion-reduce:transition-none ${
          favorite
            ? "fill-red-600 stroke-red-600 group-hover/heart:fill-red-500"
            : "fill-white/80 stroke-zinc-500 group-hover/heart:fill-red-200 group-hover/heart:stroke-red-600"
        }`}
      />
    </button>
  );
}

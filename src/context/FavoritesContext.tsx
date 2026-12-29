"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getFavoritesAction,
  markRestocksSeenAction,
  setFavoriteAction,
  type FavoritesSnapshot,
} from "@/lib/actions/favorites";
import { isUnseenRestock } from "@/lib/restock";

type FavoritesContextValue = {
  /** false — избранного нет (SQL не выполнен): сердечки не показываются. */
  available: boolean;
  favoriteIds: ReadonlySet<string>;
  toggle: (productId: string) => void;
  /** Поступления, которых покупатель ещё не видел, — число в шапке. */
  unseenCount: number;
  /** Страница избранного открыта: отмечает поступления не позже `until`
   * увиденными (null — отмечать нечего) и перечитывает список. */
  openedPage: (until: string | null) => Promise<void>;
};

const FavoritesContext = createContext<FavoritesContextValue | null>(null);
// До первого ответа сервера сердечки уже на месте, просто пустые.
const INITIAL: FavoritesSnapshot = { available: true, items: [] };

/** Избранное покупателя. Устроено как корзина (CartContext): изменения видны
 * сразу, а на сервер уходят по очереди. Список перечитывается при ошибке и при
 * возвращении на вкладку — так новые поступления видны без перезагрузки. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<FavoritesSnapshot>(INITIAL);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  /** Растёт с каждым изменением: ответ, запрошенный до него, уже устарел. */
  const versionRef = useRef(0);

  const enqueue = useCallback((job: () => Promise<void>): Promise<void> => {
    // Нет связи — остаётся то, что показано; перечитаем при следующем
    // возвращении на вкладку.
    queueRef.current = queueRef.current.then(job).catch(() => undefined);
    return queueRef.current;
  }, []);

  const read = useCallback(async () => {
    const version = versionRef.current;
    const next = await getFavoritesAction();
    // Пока ждали ответа, нажали сердечко: это изменение стоит в очереди
    // следом, и после него список перечитается (см. change).
    if (versionRef.current === version) setSnapshot(next);
  }, []);

  const change = useCallback(
    (run: () => Promise<{ error: string | null }>) => {
      versionRef.current++;
      return enqueue(async () => {
        try {
          await run();
        } finally {
          await read();
        }
      });
    },
    [enqueue, read]
  );

  useEffect(() => {
    void enqueue(read);
    function handleVisible() {
      if (document.visibilityState === "visible") void enqueue(read);
    }
    document.addEventListener("visibilitychange", handleVisible);
    return () => document.removeEventListener("visibilitychange", handleVisible);
  }, [enqueue, read]);

  const favoriteIds = useMemo(() => new Set(snapshot.items.map((item) => item.productId)), [snapshot]);

  const toggle = useCallback(
    (productId: string) => {
      const favorite = !favoriteIds.has(productId);
      setSnapshot((prev) => {
        const others = prev.items.filter((item) => item.productId !== productId);
        return {
          ...prev,
          items: favorite ? [{ productId, restockedAt: null, seenAt: null }, ...others] : others,
        };
      });
      void change(() => setFavoriteAction(productId, favorite));
    },
    [favoriteIds, change]
  );

  const openedPage = useCallback(
    (until: string | null) => (until ? change(() => markRestocksSeenAction(until)) : enqueue(read)),
    [change, enqueue, read]
  );

  const unseenCount = snapshot.items.filter(isUnseenRestock).length;

  const value = useMemo(
    () => ({ available: snapshot.available, favoriteIds, toggle, unseenCount, openedPage }),
    [snapshot.available, favoriteIds, toggle, unseenCount, openedPage]
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error("useFavorites must be used within a FavoritesProvider");
  return ctx;
}

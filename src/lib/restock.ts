/** Сколько метка «NEW» горит после того, как покупатель увидел поступление. */
export const NEW_LABEL_AFTER_SEEN_MS = 24 * 60 * 60 * 1000;

export type RestockMark = {
  /** Когда остаток последний раз вырос; null — с добавления в избранное не рос. */
  restockedAt: string | null;
  /** Когда покупатель впервые увидел это поступление. */
  seenAt: string | null;
};

/** Поступление, которого покупатель ещё не видел, — его считает шапка. */
export function isUnseenRestock({ restockedAt, seenAt }: RestockMark): boolean {
  return restockedAt !== null && seenAt === null;
}

/** Горит ли «NEW»: до просмотра — всегда, после просмотра — ещё 24 часа. */
export function isNewArrival(mark: RestockMark, now = Date.now()): boolean {
  if (mark.restockedAt === null) return false;
  if (mark.seenAt === null) return true;
  return now - Date.parse(mark.seenAt) < NEW_LABEL_AFTER_SEEN_MS;
}

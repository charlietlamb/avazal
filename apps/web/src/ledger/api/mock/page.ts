const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

export const pageOf = <T>(
  all: readonly T[],
  cursor: string | undefined,
  limit: number | undefined
) => {
  const offset = Number(cursor ?? 0);
  const end = offset + Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT);
  return {
    items: all.slice(offset, end),
    nextCursor: end < all.length ? String(end) : null,
  };
};

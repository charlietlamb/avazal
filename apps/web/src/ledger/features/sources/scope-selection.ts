import type { ScopeItem } from "@/ledger/features/sources/scope-item";

export type BulkCheck = "none" | "some" | "all";

const checkOf = (picked: number, total: number): BulkCheck => {
  if (picked === 0) {
    return "none";
  }
  return picked === total ? "all" : "some";
};

export const bulkOf = (
  items: readonly ScopeItem[],
  chosen: ReadonlySet<string>
) => {
  const ids = items
    .filter((item) => item.locked === undefined)
    .map(({ id }) => id);
  const picked = ids.filter((id) => chosen.has(id)).length;
  return { ids, picked, total: ids.length, check: checkOf(picked, ids.length) };
};

export const withToggled = (
  chosen: Iterable<string>,
  ids: readonly string[],
  selected: boolean
): ReadonlySet<string> => {
  const next = new Set(chosen);
  for (const id of ids) {
    if (selected) {
      next.add(id);
    } else {
      next.delete(id);
    }
  }
  return next;
};

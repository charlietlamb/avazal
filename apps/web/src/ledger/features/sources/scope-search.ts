import type { ScopeItem } from "@/ledger/features/sources/scope-item";

const WORD_BREAK = /[-_.\s/]/;
const LEADING_HASH = /^#+/;

const needleOf = (query: string) =>
  query.trim().toLowerCase().replace(LEADING_HASH, "");

const rankOf = (name: string, needle: string) => {
  const lower = name.toLowerCase();
  if (lower.startsWith(needle)) {
    return 0;
  }
  if (lower.split(WORD_BREAK).some((word) => word.startsWith(needle))) {
    return 1;
  }
  return lower.includes(needle) ? 2 : undefined;
};

export const searchScopes = (items: readonly ScopeItem[], query: string) => {
  const needle = needleOf(query);
  return items
    .flatMap((item, index) => {
      const rank = needle ? rankOf(item.name, needle) : 0;
      return rank === undefined ? [] : [{ item, index, rank }];
    })
    .toSorted(
      (a, b) =>
        a.rank - b.rank ||
        Number(b.item.selected) - Number(a.item.selected) ||
        a.index - b.index
    )
    .map(({ item }) => item);
};

export const isSearching = (query: string) => needleOf(query) !== "";

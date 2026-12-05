import type { SourceItem } from "@/ledger/features/sources/source-item";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";

export const filterSources = (
  items: readonly SourceItem[],
  { q, status }: Pick<SourcesSearch, "q" | "status">
): SourceItem[] => {
  const needle = q?.trim().toLowerCase() ?? "";
  return items.filter(
    (item) =>
      (status === undefined || item.status === status) &&
      (needle === "" ||
        item.name.toLowerCase().includes(needle) ||
        item.lastEvent?.title.toLowerCase().includes(needle))
  );
};

import type { Source } from "@/ledger/api/contract/source";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";

export const filterSources = (
  sources: readonly Source[],
  { q, status }: Pick<SourcesSearch, "q" | "status">
): Source[] => {
  const needle = q?.trim().toLowerCase() ?? "";
  return sources.filter(
    (source) =>
      (status === undefined || source.status === status) &&
      (needle === "" ||
        source.name.toLowerCase().includes(needle) ||
        source.lastEvent?.title.toLowerCase().includes(needle))
  );
};

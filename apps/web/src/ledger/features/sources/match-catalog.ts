import type { SourceKind, SourceSummary } from "@/ledger/api/contract/source";

export const matchCatalog = (
  items: readonly SourceSummary[],
  query: string,
  kind?: SourceKind
) => {
  const needle = query.trim().toLowerCase();
  const matches = items.filter((item) =>
    item.name.toLowerCase().includes(needle)
  );
  return {
    matches,
    selected: matches.find((item) => item.kind === kind) ?? matches[0],
  };
};

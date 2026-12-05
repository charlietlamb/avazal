import type { SourceKind } from "@/ledger/api/contract/source";

export const matchCatalog = <
  Entry extends { readonly kind: SourceKind; readonly name: string },
>(
  items: readonly Entry[],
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

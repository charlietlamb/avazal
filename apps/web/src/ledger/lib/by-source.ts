import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";

export const bySource = <T extends { readonly kind: SourceKind }>(
  items: readonly T[]
): T[] =>
  items.toSorted(
    (a, b) => SOURCE_KINDS.indexOf(a.kind) - SOURCE_KINDS.indexOf(b.kind)
  );

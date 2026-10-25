import type { Table } from "drizzle-orm";
import { indexTerms, lookupHash } from "./blind-index";
import { openBytes, type ScopeKeys, sealBytes } from "./scope-keys";
import type { CellSchemas, CellValues, SealedTable } from "./sealed-table";

type Row = Readonly<Record<string, unknown>>;

const derived = <C extends CellSchemas>(
  spec: SealedTable<Table, C>,
  keys: ScopeKeys,
  row: Row,
  present: (cell: string) => boolean
) => {
  const cells = row as CellValues<C>;
  const out: Record<string, unknown> = {};
  const search = spec.search;
  if (search?.from.some(present)) {
    if (!search.from.every(present)) {
      throw new Error("search terms need every source cell in the same write");
    }
    out.searchTerms = indexTerms(
      keys,
      search.text(cells),
      search.tags?.(cells)
    );
  }
  for (const [column, lookup] of Object.entries(spec.lookups ?? {})) {
    if (lookup !== undefined && present(lookup.from)) {
      const value = lookup.value(cells);
      out[column] = value === null ? null : lookupHash(keys, value);
    }
  }
  return out;
};

export const sealRow = <C extends CellSchemas>(
  spec: SealedTable<Table, C>,
  keys: ScopeKeys,
  row: Row
) => {
  const present = (cell: string) => row[cell] !== undefined;
  const out: Record<string, unknown> = {
    ...row,
    ...derived(spec, keys, row, present),
  };
  for (const [cell, codec] of Object.entries(spec.codecs)) {
    const value = row[cell];
    if (present(cell) && value !== null) {
      out[cell] = sealBytes(keys, spec.aad(cell, out), codec.toBytes(value));
    }
  }
  return out;
};

export const openRow = <C extends CellSchemas>(
  spec: SealedTable<Table, C>,
  keys: ScopeKeys,
  row: Row
) => {
  const out: Record<string, unknown> = { ...row };
  for (const [cell, codec] of Object.entries(spec.codecs)) {
    const value = row[cell];
    if (value instanceof Uint8Array) {
      out[cell] = codec.fromBytes(openBytes(keys, spec.aad(cell, row), value));
    }
  }
  return out;
};

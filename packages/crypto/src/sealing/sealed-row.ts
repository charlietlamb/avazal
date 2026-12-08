import type { Table } from "drizzle-orm";
import { indexTerms, lookupHash } from "../blind/blind-index";
import { SealedTableInvariant } from "../errors";
import { openBytes, type ScopeKeys, sealBytes } from "../scopes/scope-keys";
import type { CellSchemas, CellValues, Row, SealedTable } from "./sealed-table";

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
      throw new SealedTableInvariant({
        reason: "partial-search-write",
        message: "search terms need every source cell in the same write",
      });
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
  const aadOf = spec.rowAad(row);
  for (const [cell, codec] of Object.entries(spec.codecs)) {
    const value = row[cell];
    if (value instanceof Uint8Array) {
      out[cell] = codec.fromBytes(openBytes(keys, aadOf(cell), value));
    }
  }
  return out;
};

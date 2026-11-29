import { describe, expect, test } from "bun:test";
import { schema } from "@avazal/db/schema";
import { getTableColumns, getTableName, is, Table } from "drizzle-orm";
import { SealedTablesRegistry } from "../../src/keys/repositories/sealed-registry";

const UNSEALED_BYTES = new Set([
  "data_keys.wrappedKey",
  "agent_identities.photo",
  "ambient_labels.textHmac",
]);

const registered = new Set(
  SealedTablesRegistry.tables.flatMap((spec) =>
    [...Object.keys(spec.cells), ...Object.keys(spec.lookups ?? {})].map(
      (column) => `${spec.name}.${column}`
    )
  )
);

const byteColumns = Object.values(schema).flatMap((value) =>
  is(value, Table)
    ? Object.entries(getTableColumns(value)).flatMap(([prop, column]) =>
        column.getSQLType() === "bytea"
          ? [`${getTableName(value)}.${prop}`]
          : []
      )
    : []
);

describe("sealed registry", () => {
  test("every sealed column belongs to a registered table so rotation reseals it", () => {
    expect(
      byteColumns.filter(
        (column) => !(registered.has(column) || UNSEALED_BYTES.has(column))
      )
    ).toEqual([]);
  });
});

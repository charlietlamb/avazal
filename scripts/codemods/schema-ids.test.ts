import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { schemaIdMapping } from "./schema-id-mapping";
import { rewriteSchemaIds } from "./schema-ids";

test("brands only explicitly mapped string leaves and preserves wrappers", () => {
  const source = `const Item = Schema.Union(
    Schema.TaggedStruct("Owned", {
      ownerId: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))).annotations({ title: "Owners" }),
    }),
    Schema.TaggedStruct("Foreign", { ownerId: Schema.String })
  );`;
  const mapping = { "Item.Owned.ownerId": "UserId" };
  const expected = source.replace(
    "Schema.Array(Schema.String)",
    'Schema.Array(Schema.String.pipe(Schema.brand("UserId")))'
  );
  expect(rewriteSchemaIds("item.ts", source, mapping)).toBe(expected);
  expect(rewriteSchemaIds("item.ts", expected, mapping)).toBe(expected);
});

test("fails closed when a mapped field is missing or has drifted", () => {
  const mapping = { "Item.ownerId": "UserId" };
  expect(() =>
    rewriteSchemaIds("item.ts", "const Item = Schema.Struct({});", mapping)
  ).toThrow("missing mapped fields Item.ownerId");
  expect(() =>
    rewriteSchemaIds(
      "item.ts",
      "const Item = Schema.Struct({ ownerId: Schema.String.pipe(Schema.trimmed()) });",
      mapping
    )
  ).toThrow("unexpected schema for Item.ownerId");
});

test("the reviewed mapping is fully applied", () => {
  for (const [file, mapping] of Object.entries(schemaIdMapping)) {
    const path = resolve(import.meta.dir, "../../packages/schema/src", file);
    const source = readFileSync(path, "utf8");
    expect(rewriteSchemaIds(file, source, mapping)).toBe(source);
  }
});

test("a named UUID replacement keeps optional wrappers and rejects string drift", () => {
  const mapping = { "Item.repair": "UUID=RepairId" };
  const source =
    "const Item = Schema.Struct({ repair: Schema.optional(Schema.UUID) });";
  const expected = source.replace("Schema.UUID", "RepairId");
  expect(rewriteSchemaIds("item.ts", source, mapping)).toBe(expected);
  expect(rewriteSchemaIds("item.ts", expected, mapping)).toBe(expected);
  expect(() =>
    rewriteSchemaIds("item.ts", source.replace("UUID", "String"), mapping)
  ).toThrow("unexpected schema for Item.repair");
});

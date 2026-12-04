import { expectTypeOf, test } from "bun:test";
import type { DataKeyRow } from "@avazal/crypto/keys/data-keys/data-key-store";
import type { dataKey } from "../../src/schema";

test("the crypto DataKeyRow port matches the data_key table row both ways", () => {
  expectTypeOf<
    Readonly<typeof dataKey.$inferSelect>
  >().toEqualTypeOf<DataKeyRow>();
});

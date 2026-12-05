import { expect, test } from "bun:test";
import { publicOperations } from "@avazal/ledger/api/catalog";
import { LEDGER_API_ORIGIN } from "@avazal/ledger/api/endpoints";
import { ledgerSpecOf } from "./spec";

test("the reference uses the public Ledger origin and all Ledger operations", () => {
  const spec = ledgerSpecOf();
  expect(spec.servers.map(({ url }) => url)).toEqual([LEDGER_API_ORIGIN]);
  expect(Object.keys(spec.paths).sort()).toEqual(
    publicOperations()
      .map(({ path }) => path)
      .sort()
  );
  expect(spec.paths["/v1/events.search"]?.post?.["x-mint"]).toMatchObject({
    metadata: { title: "Search events" },
    content: expect.stringContaining("ledger:read"),
  });
});

test("the playground only offers bearer authentication for endpoints that accept it", () => {
  const spec = ledgerSpecOf();
  expect(spec.components.securitySchemes.bearerAuth).toEqual({
    type: "http",
    scheme: "bearer",
  });
  for (const { path, personOnly } of publicOperations()) {
    expect(spec.paths[path]?.post?.security ?? []).toEqual(
      personOnly ? [] : [{ bearerAuth: [] }]
    );
  }
});

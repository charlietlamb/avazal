import { expect, test } from "bun:test";
import { Schema } from "effect";
import { LinkerResult } from "./linker-contract";

test("retains producer organization IDs and accepts legacy rows without them", () => {
  const legacy = {
    op: "assert",
    from: "github:orchid-labs/fulfillment/pull/302",
    to: "linear:FUL-409",
    rel: "fixes",
    tier: "extracted",
    confidence: 1,
    method: "closing-word",
    linkerVersion: "linker@1",
    evidence: [],
  } as const;
  const current = { ...legacy, organizationId: "org_fixture_0" };
  const decode = Schema.decodeUnknownSync(LinkerResult);
  expect(decode({ assertions: [legacy, current] }).assertions).toEqual([
    legacy,
    current,
  ]);
});

import { expect, test } from "bun:test";
import { Schema } from "effect";
import {
  ApiKind,
  catalogOf,
  fromWire,
  toWire,
} from "../../src/api/sources/wire-kinds";

test("only generic is renamed on the wire", () => {
  expect(toWire("generic")).toBe("webhook");
  expect(toWire("github")).toBe("github");
  expect(fromWire("webhook")).toBe("generic");
  expect(fromWire("github")).toBe("github");
});

test("the catalog has an entry for every registry kind and it round-trips", () => {
  const items = catalogOf({ generic: {}, github: {}, slack: {} });
  expect(items).toEqual([
    { id: "cat_webhook", kind: "webhook", name: "Webhook" },
    { id: "cat_github", kind: "github", name: "GitHub" },
    { id: "cat_slack", kind: "slack", name: "Slack" },
  ]);
  for (const { kind } of items) {
    expect(toWire(fromWire(kind))).toBe(kind);
  }
  expect(Schema.encodeSync(ApiKind)("generic")).toBe("webhook");
});

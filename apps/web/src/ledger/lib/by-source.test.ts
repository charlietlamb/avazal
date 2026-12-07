import { describe, expect, test } from "bun:test";
import type { SourceKind } from "@/ledger/api/contract/source";
import { bySource } from "@/ledger/lib/by-source";

const kinds = (items: readonly { readonly kind: SourceKind }[]) =>
  items.map(({ kind }) => kind);

describe("bySource", () => {
  test("orders GitHub, Linear, Slack, then the other sources", () => {
    const items = (["webhook", "slack", "github", "linear"] as const).map(
      (kind) => ({ kind })
    );
    expect(kinds(bySource(items))).toEqual([
      "github",
      "linear",
      "slack",
      "webhook",
    ]);
  });

  test("keeps accounts of the same source in their original order", () => {
    const items = [
      { kind: "slack", key: "a" },
      { kind: "github", key: "b" },
      { kind: "slack", key: "c" },
    ] as const;
    expect(bySource(items).map(({ key }) => key)).toEqual(["b", "a", "c"]);
  });

  test("leaves the input untouched", () => {
    const items = [{ kind: "slack" }, { kind: "github" }] as const;
    bySource(items);
    expect(kinds(items)).toEqual(["slack", "github"]);
  });
});

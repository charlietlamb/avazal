import { describe, expect, test } from "bun:test";
import type { LedgerEvent } from "@/ledger/api/contract/event";
import { chainKeyOf } from "@/ledger/features/chains/chain-key-of";

const event = (subject: string, refs: LedgerEvent["refs"] = []) =>
  ({ subject, refs }) as unknown as LedgerEvent;

describe("chainKeyOf", () => {
  test("uses a Linear subject directly", () => {
    expect(chainKeyOf(event("linear:ENG-412"))).toBe("ENG-412");
  });

  test("follows a ref to a Linear issue", () => {
    const merged = event("github:pr/1184", [
      { rel: "mentions", to: "slack:thread/1" },
      { rel: "fixes", to: "linear:ENG-418" },
    ]);
    expect(chainKeyOf(merged)).toBe("ENG-418");
  });

  test("is undefined without a Linear link", () => {
    expect(chainKeyOf(event("slack:thread/1"))).toBeUndefined();
  });
});

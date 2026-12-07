import { describe, expect, it } from "bun:test";
import { iconOf, toneOf } from "@/ledger/features/chains/chain-tone";

describe("chain state icons", () => {
  it("tells in review apart from in progress within the moving group", () => {
    expect(toneOf("in_review")).toBe(toneOf("in_progress"));
    expect(iconOf("in_review")).toBe("review");
    expect(iconOf("in_progress")).toBe("doing");
  });

  it("gives every open state its own icon", () => {
    const open = [
      "todo",
      "in_progress",
      "in_review",
      "deploy_failed",
      "shipped",
    ] as const;
    expect(new Set(open.map(iconOf)).size).toBe(open.length);
  });
});

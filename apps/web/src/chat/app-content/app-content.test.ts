import { describe, expect, test } from "bun:test";
import { carriesText } from "@/chat/app-content/app-content";

describe("carriesText", () => {
  test("is false when the blocks hold no text, so the message text shows", () => {
    expect(
      carriesText([
        { kind: "divider" },
        { kind: "unknown", label: "A chart block" },
      ])
    ).toBe(false);
  });

  test("is true when a block renders text", () => {
    expect(
      carriesText([{ kind: "divider" }, { kind: "rich", text: { blocks: [] } }])
    ).toBe(true);
  });
});

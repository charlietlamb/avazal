import { describe, expect, test } from "bun:test";
import { coversText } from "@/chat/app-content/app-content";

describe("coversText", () => {
  test("is false when every block is unknown, so the message text shows", () => {
    expect(coversText([{ kind: "unknown", label: "A chart block" }])).toBe(
      false
    );
    expect(coversText([])).toBe(false);
  });

  test("is true once any block renders", () => {
    expect(
      coversText([
        { kind: "unknown", label: "A chart block" },
        { kind: "divider" },
      ])
    ).toBe(true);
  });
});

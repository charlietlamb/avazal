import { describe, expect, test } from "bun:test";
import { isJumbo } from "@/components/chat/rich-text";

const section = (
  ...inlines: (
    | { readonly _tag: "Emoji"; readonly name: string }
    | { readonly _tag: "Text"; readonly text: string }
  )[]
) => ({ blocks: [{ _tag: "Section" as const, inlines }] });

describe("isJumbo", () => {
  test("is true for a message of only emoji", () => {
    expect(
      isJumbo(
        section(
          { _tag: "Emoji", name: "tada" },
          { _tag: "Text", text: " " },
          { _tag: "Emoji", name: "tada" }
        )
      )
    ).toBe(true);
  });

  test("is false once there is any text", () => {
    expect(
      isJumbo(
        section({ _tag: "Emoji", name: "tada" }, { _tag: "Text", text: "yay" })
      )
    ).toBe(false);
    expect(isJumbo(section({ _tag: "Text", text: " " }))).toBe(false);
  });
});

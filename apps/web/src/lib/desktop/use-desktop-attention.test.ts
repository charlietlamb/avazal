import { expect, test } from "bun:test";
import { attentionCopy } from "@/lib/desktop/use-desktop-attention";

test("notification copy counts new emails", () => {
  expect(attentionCopy(1)).toBe("A new email needs a reply");
  expect(attentionCopy(3)).toBe("3 new emails need a reply");
});

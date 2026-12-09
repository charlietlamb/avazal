import { describe, expect, test } from "bun:test";
import { nextInboxAsk } from "./next-inbox-ask";

describe("nextInboxAsk", () => {
  test("selects the following row even when an earlier row exists", () => {
    expect(nextInboxAsk(["first", "selected", "last"], "selected")).toBe(
      "last"
    );
  });

  test("selects the prior row when removing the last row", () => {
    expect(nextInboxAsk(["first", "last"], "last")).toBe("first");
  });

  test("clears the selection when the only row is removed", () => {
    expect(nextInboxAsk(["only"], "only")).toBeUndefined();
  });

  test("selects the first visible row when marking an unlisted deep link", () => {
    expect(nextInboxAsk(["first", "last"], "unlisted")).toBe("first");
  });
});

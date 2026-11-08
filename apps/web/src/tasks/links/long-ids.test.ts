import { describe, expect, test } from "bun:test";
import { splitLongIds, withoutProtocol } from "@/tasks/links/long-ids";

describe("long ids", () => {
  test("shortens UUIDs and 24-character hex ids to first 8 … last 4", () => {
    expect(
      splitLongIds(
        "customer e4986aa9-1cd8-4a37-a694-cb24a027dfb6 and 65a1f0c2b9e4d7a8c3f10b2e left"
      )
    ).toEqual([
      { id: false, text: "customer " },
      { id: true, text: "e4986aa9…dfb6" },
      { id: false, text: " and " },
      { id: true, text: "65a1f0c2…0b2e" },
      { id: false, text: " left" },
    ]);
  });

  test("leaves short hex and plain words alone", () => {
    expect(splitLongIds("PR #5732 deadbeef")).toEqual([
      { id: false, text: "PR #5732 deadbeef" },
    ]);
  });

  test("drops the protocol from a bare link", () => {
    expect(withoutProtocol("https://autumn.slack.com/archives/C09")).toBe(
      "autumn.slack.com/archives/C09"
    );
  });
});

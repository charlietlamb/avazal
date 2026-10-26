import { describe, expect, test } from "bun:test";
import { linkLabel } from "@/chat/link-label";

describe("linkLabel", () => {
  test("shows the host and path for a bare url", () => {
    expect(
      linkLabel("https://www.linear.app/autumn/issue/BIL-212/", null)
    ).toEqual({
      label: "linear.app/autumn/issue/BIL-212",
      detail: null,
    });
  });

  test("keeps a written label and adds the host", () => {
    expect(linkLabel("https://notion.so/pricing", "pricing brief")).toEqual({
      label: "pricing brief",
      detail: "notion.so",
    });
  });

  test("drops the host when the label already is the address", () => {
    expect(linkLabel("https://useautumn.com/", "useautumn.com")).toEqual({
      label: "useautumn.com",
      detail: null,
    });
  });

  test("falls back to the raw text for addresses it cannot read", () => {
    expect(linkLabel("mailto-ish", "Write to us")).toEqual({
      label: "Write to us",
      detail: null,
    });
  });
});

import { describe, expect, test } from "bun:test";
import { linkLabel, needsTitle } from "@/chat/media/links/link-label";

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
  test("ignores a label that is only a symbol", () => {
    expect(linkLabel("https://app.devin.ai/sessions/abc123", "[↗]")).toEqual({
      label: "app.devin.ai/sessions/abc123",
      detail: null,
    });
  });

  test("uses the page title with the host when the label says nothing", () => {
    expect(
      linkLabel(
        "https://app.devin.ai/sessions/abc123",
        "[↗]",
        "Fix billing sync"
      )
    ).toEqual({ label: "Fix billing sync", detail: "app.devin.ai" });
  });

  test("a written label still wins over the page title", () => {
    expect(
      linkLabel("https://notion.so/pricing", "pricing brief", "Pricing")
    ).toEqual({ label: "pricing brief", detail: "notion.so" });
  });
  test("only links without a written label need a page title", () => {
    expect([
      needsTitle("https://app.devin.ai/sessions/abc", "[↗]"),
      needsTitle("https://app.devin.ai/sessions/abc", null),
      needsTitle("https://notion.so/pricing", "pricing brief"),
      needsTitle("not a url", null),
    ]).toEqual([true, true, false, false]);
  });
});

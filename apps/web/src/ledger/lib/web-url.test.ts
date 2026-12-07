import { describe, expect, test } from "bun:test";
import { webUrl } from "@/ledger/lib/web-url";

describe("webUrl", () => {
  test("keeps web links", () => {
    expect(webUrl("https://github.com/a/b/pull/1")).toBe(
      "https://github.com/a/b/pull/1"
    );
  });

  test("drops script, data and relative links", () => {
    for (const value of [
      "javascript:alert(1)",
      " JavaScript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "/settings",
      "not a url",
      undefined,
    ]) {
      expect(webUrl(value)).toBeUndefined();
    }
  });
});

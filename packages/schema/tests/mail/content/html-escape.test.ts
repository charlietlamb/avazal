import { describe, expect, test } from "bun:test";
import { escapeHtml } from "../../../src/mail/content/html-escape";

describe("escapeHtml", () => {
  test("escapes the five HTML special characters and nothing else", () => {
    expect(escapeHtml(`<a href="x">Tom & Jerry's</a> ok`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt; ok"
    );
  });

  test("escapes an ampersand once, so existing entities are not decoded", () => {
    expect(escapeHtml("&amp;")).toBe("&amp;amp;");
  });
});

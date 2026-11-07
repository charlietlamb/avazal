import { expect, test } from "bun:test";
import { sectionNameReady } from "@/components/chat/sidebar/sections/section-name-ready";

test("a section name saves only once it is non-blank and changed", () => {
  expect(sectionNameReady("", "")).toBe(false);
  expect(sectionNameReady("   ", "")).toBe(false);
  expect(sectionNameReady("Projects", "Projects")).toBe(false);
  expect(sectionNameReady("  Projects ", "Projects")).toBe(false);
  expect(sectionNameReady("Projects", "")).toBe(true);
  expect(sectionNameReady("Clients", "Projects")).toBe(true);
});

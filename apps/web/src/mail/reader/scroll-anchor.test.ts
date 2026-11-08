import { expect, test } from "bun:test";
import { anchoredScrollTop } from "@/mail/reader/scroll-anchor";

test("scrolls by however far the anchor moved so it stays put on screen", () => {
  expect(anchoredScrollTop(400, 320, 500)).toBe(580);
});

test("scrolls back when content above the anchor shrank", () => {
  expect(anchoredScrollTop(400, 320, 200)).toBe(280);
});

test("leaves the scroll alone when the anchor did not move", () => {
  expect(anchoredScrollTop(400, 320, 320)).toBe(400);
});

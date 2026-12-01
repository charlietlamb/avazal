import { expect, test } from "bun:test";
import { streamStart } from "@/mail/reader/stream-start";

test("a short newest message opens with the stream scrolled to the end", () => {
  expect(
    streamStart({
      clientHeight: 600,
      newestHeight: 120,
      newestTop: 1800,
      scrollHeight: 2000,
    })
  ).toBe(1400);
});

test("a newest message taller than the view opens at its first line", () => {
  expect(
    streamStart({
      clientHeight: 600,
      newestHeight: 900,
      newestTop: 1100,
      scrollHeight: 2000,
    })
  ).toBe(1100);
});

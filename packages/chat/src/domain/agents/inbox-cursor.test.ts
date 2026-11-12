import { expect, test } from "bun:test";
import { Option } from "effect";
import { decodeInboxCursor, encodeInboxCursor, remember } from "./inbox-cursor";

test("round-trips through its opaque string", () => {
  const cursor = { seqs: { ws: 7 }, seen: ["c:1"] };
  expect(decodeInboxCursor(encodeInboxCursor(cursor))).toEqual(
    Option.some(cursor)
  );
});

test("treats a foreign cursor as no cursor", () => {
  expect(Option.isNone(decodeInboxCursor("not-a-cursor"))).toBe(true);
});

test("remembers each prompt once and keeps only the newest", () => {
  expect(remember(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
  const many = Array.from({ length: 250 }, (_, index) => `m${index}`);
  const kept = remember([], many);
  expect(kept).toHaveLength(200);
  expect(kept[0]).toBe("m50");
});

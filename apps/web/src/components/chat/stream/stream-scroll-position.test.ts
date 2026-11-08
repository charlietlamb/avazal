import { expect, test } from "bun:test";
import {
  keptAnchor,
  left,
  type ReadingPosition,
} from "@/components/chat/stream/stream-scroll-position";

const NOW = 1_000_000_000;
const reading: ReadingPosition = {
  anchor: { key: "row", offset: 12 },
  bottom: false,
  leftAt: null,
};

test("a stream left moments ago reopens where the reader was", () => {
  expect(keptAnchor(left(reading, NOW - 30_000), false, NOW)).toEqual(
    reading.anchor
  );
});

test("a stream left a while ago reopens at the bottom", () => {
  expect(keptAnchor(left(reading, NOW - 10 * 60_000), false, NOW)).toBeNull();
});

test("a stream kept open in another tab reopens where the reader was", () => {
  expect(keptAnchor(left(reading, NOW - 10 * 60_000), true, NOW)).toEqual(
    reading.anchor
  );
});

test("a stream never read up from reopens at the bottom", () => {
  expect(keptAnchor(undefined, true, NOW)).toBeNull();
  expect(left(undefined, NOW)).toBeUndefined();
});

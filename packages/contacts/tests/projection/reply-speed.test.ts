import { expect, test } from "bun:test";
import { typicalReplyHours } from "../../src/domain/reply-speed";

const hours = (...values: number[]) => values.map((value) => value * 60);

test("the typical reply time is the median of the replies", () => {
  expect(typicalReplyHours(hours(1, 2, 3, 48))).toBe(2.5);
});

test("fewer than three replies give no typical reply time", () => {
  expect(typicalReplyHours(hours(1, 2))).toBeNull();
  expect(typicalReplyHours([])).toBeNull();
});

test("only the latest twenty replies count", () => {
  expect(
    typicalReplyHours([
      ...hours(...new Array<number>(20).fill(100)),
      ...hours(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1),
    ])
  ).toBe(1);
});

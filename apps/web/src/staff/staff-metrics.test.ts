import { expect, test } from "bun:test";
import { formatAgo, formatCount, formatShare } from "./staff-metrics";

test("staff table shares suppress empty totals without hiding measured zeros", () => {
  expect(formatShare(0, 0)).toBe("—");
  expect(formatShare(null, 8)).toBe("—");
  expect(formatShare(0, null)).toBe("—");
  expect(formatShare(0, 8)).toBe("0 of 8");
  expect(formatShare(4, 8)).toBe("4 of 8");
  expect(formatCount(0)).toBe("0");
  expect(formatAgo(null, 0)).toBe("—");
});

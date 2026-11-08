import { describe, expect, test } from "bun:test";
import { formatTaskDate, parseTaskDate } from "@/tasks/cells/task-date";

describe("task dates", () => {
  test("reads today, this year and other years", () => {
    expect(formatTaskDate("2026-11-01", "2026-11-01")).toBe("Today");
    expect(formatTaskDate("2026-11-02", "2026-11-01")).toBe("Nov 2");
    expect(formatTaskDate("2026-11-07", "2026-11-01")).toBe("Nov 7");
    expect(formatTaskDate("2027-01-04", "2026-11-01")).toBe("Jan 4, 2027");
  });

  test("parses typed dates in either order and rejects impossible ones", () => {
    expect(parseTaskDate("7 Nov", 2026)).toBe("2026-11-07");
    expect(parseTaskDate("Nov 7", 2026)).toBe("2026-11-07");
    expect(parseTaskDate("7 November 2027", 2026)).toBe("2027-11-07");
    expect(parseTaskDate("2026-02-03", 2020)).toBe("2026-02-03");
    expect(parseTaskDate("31 Feb", 2026)).toBeNull();
    expect(parseTaskDate("soon", 2026)).toBeNull();
  });
});

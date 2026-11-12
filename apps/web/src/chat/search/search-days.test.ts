import { describe, expect, test } from "bun:test";
import { searchDays } from "@/chat/search/search-days";

const now = new Date(2026, 10, 11, 15, 0);
const at = (day: number, hour: number) => new Date(2026, 10, day, hour);

describe("searchDays", () => {
  test("buckets into Today, Yesterday and Earlier and keeps the given order", () => {
    const items = [at(3, 9), at(11, 10), at(10, 16), at(11, 9), at(1, 9)];
    expect(searchDays(items, (item) => item, now)).toEqual([
      { label: "Today", items: [at(11, 10), at(11, 9)] },
      { label: "Yesterday", items: [at(10, 16)] },
      { label: "Earlier", items: [at(3, 9), at(1, 9)] },
    ]);
  });

  test("leaves out empty days", () => {
    expect(searchDays([at(2, 9)], (item) => item, now)).toEqual([
      { label: "Earlier", items: [at(2, 9)] },
    ]);
  });
});

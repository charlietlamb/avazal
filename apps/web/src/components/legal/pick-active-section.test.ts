import { describe, expect, test } from "bun:test";
import {
  pickActiveSection,
  READING_LINE,
} from "@/components/legal/pick-active-section";

describe("pickActiveSection", () => {
  test("starts on the first section before any heading reaches the line", () => {
    expect(pickActiveSection({ atBottom: false, tops: [400, 900] })).toBe(0);
  });

  test("picks the last heading at or above the reading line", () => {
    const tops = [-600, -80, READING_LINE, 500];
    expect(pickActiveSection({ atBottom: false, tops })).toBe(2);
  });

  test("short sections become active as soon as their heading passes", () => {
    const tops = [-40, READING_LINE - 1, 300];
    expect(pickActiveSection({ atBottom: false, tops })).toBe(1);
  });

  test("the last section wins once the page is scrolled to the bottom", () => {
    const tops = [-900, -200, 60, 420];
    expect(pickActiveSection({ atBottom: true, tops })).toBe(3);
  });
});

import { describe, expect, test } from "bun:test";
import { openingMinutes, workingStart } from "@/calendar/grid/opening-scroll";

const VIEW = 480;

describe("openingMinutes", () => {
  test("opens at the working start when nothing is earlier", () => {
    expect(
      openingMinutes({ nowMinutes: null, starts: [600], viewMinutes: VIEW })
    ).toBe(480);
  });
  test("opens 30 minutes above an earlier event", () => {
    expect(
      openingMinutes({ nowMinutes: null, starts: [420], viewMinutes: VIEW })
    ).toBe(390);
  });
  test("puts now a third of the way down when it's out of view", () => {
    expect(
      openingMinutes({ nowMinutes: 1320, starts: [], viewMinutes: VIEW })
    ).toBe(1160);
  });
  test("leaves the view alone when now is already in it", () => {
    expect(
      openingMinutes({ nowMinutes: 640, starts: [], viewMinutes: VIEW })
    ).toBe(480);
  });
});

test("workingStart takes the earliest range and falls back to 08:00", () => {
  expect(workingStart([])).toBe(480);
  expect(
    workingStart([
      { day: "monday", start: 570, end: 1020 },
      { day: "tuesday", start: 540, end: 1020 },
    ])
  ).toBe(540);
});

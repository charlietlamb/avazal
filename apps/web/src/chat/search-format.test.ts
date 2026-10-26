import { describe, expect, test } from "bun:test";
import { providerNote, resultsLabel, searchTime } from "@/chat/search-format";

const now = new Date("2026-10-21T10:15:00Z");
const zone = "UTC";

describe("searchTime", () => {
  test("today and yesterday name the day and the clock", () => {
    expect(searchTime(new Date("2026-10-21T10:22:00Z"), now, zone)).toBe(
      "Today 10:22 AM"
    );
    expect(searchTime(new Date("2026-10-20T16:40:00Z"), now, zone)).toBe(
      "Yesterday 4:40 PM"
    );
  });

  test("this week shows the weekday and clock, older shows the date", () => {
    expect(searchTime(new Date("2026-10-19T09:12:00Z"), now, zone)).toBe(
      "Mon 9:12 AM"
    );
    expect(searchTime(new Date("2026-09-30T09:12:00Z"), now, zone)).toBe(
      "30 Sep"
    );
  });

  test("yesterday is the calendar day before, after the clocks go forward", () => {
    const afterChange = new Date("2026-03-29T23:30:00Z");
    expect([
      searchTime(
        new Date("2026-03-29T12:00:00Z"),
        afterChange,
        "Europe/London"
      ),
      searchTime(
        new Date("2026-03-28T12:00:00Z"),
        afterChange,
        "Europe/London"
      ),
    ]).toEqual(["Yesterday 1:00 PM", "Sat 12:00 PM"]);
  });
});

describe("resultsLabel", () => {
  test("pluralises", () => {
    expect(resultsLabel(1)).toBe("1 result");
    expect(resultsLabel(12)).toBe("12 results");
  });
});

describe("providerNote", () => {
  test("names the provider for each search state", () => {
    expect(providerNote("unused", "Slack")).toBe(
      "Recent messages come from Avazal first. Older ones are fetched from Slack when Avazal runs out of matches."
    );
    expect(providerNote("searched", "Slack")).toBe(
      "Recent messages come from Avazal first. Older ones were fetched from Slack."
    );
    expect(providerNote("unavailable", null)).toBe(
      "Only messages saved in Avazal are shown. Searching your workspace isn't available."
    );
    expect(providerNote("busy", "Slack")).toBe(
      "Recent messages come from Avazal first. Slack is busy, so older ones may be missing. Try again in a minute."
    );
  });
});

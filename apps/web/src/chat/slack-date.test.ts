import { describe, expect, test } from "bun:test";
import { slackDate } from "@/chat/slack-date";

const NOW = new Date("2026-10-25T09:00:00Z");
const AT = new Date("2026-10-26T10:00:00Z");
const ZONE = "Europe/London";

describe("slackDate", () => {
  test.each<[string, string]>([
    ["{date_num}", "2026-10-26"],
    ["{date}", "26 October 2026"],
    ["{date_short}", "Mon 26 Oct"],
    ["{date_long}", "Monday, 26 October 2026"],
    ["{date_long_full} at {time}", "Monday, 26 October 2026 at 10:00"],
    ["{date_short_pretty} at {time}", "Tomorrow at 10:00"],
    ["{time_secs}", "10:00:00"],
    ["{ago}", "in 1 day"],
    ["Due {date_short}, {time}", "Due Mon 26 Oct, 10:00"],
  ])("%p", (format, expected) => {
    expect(slackDate(format, AT, NOW, "fallback", ZONE)).toBe(expected);
  });

  test("renders in the viewer's time zone", () => {
    expect(slackDate("{time}", AT, NOW, "x", "America/New_York")).toBe("06:00");
  });

  test("adds the year to short dates outside this year", () => {
    expect(
      slackDate(
        "{date_short}",
        new Date("2025-03-01T12:00:00Z"),
        NOW,
        "x",
        ZONE
      )
    ).toBe("Sat, 1 Mar 2025");
  });

  test("uses the fallback when the format has no tokens or the date is bad", () => {
    expect(slackDate("no tokens", AT, NOW, "26 Oct", ZONE)).toBe("26 Oct");
    expect(slackDate("{date}", new Date(Number.NaN), NOW, "26 Oct", ZONE)).toBe(
      "26 Oct"
    );
  });
});

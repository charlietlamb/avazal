import { describe, expect, test } from "bun:test";
import { tz } from "@date-fns/tz";
import { format } from "date-fns";
import { formatInZone, zoneAbbreviation } from "./format-date";

const CLOCK = "EEE d MMM HH:mm";
const at = (iso: string) => new Date(iso);

describe("formatInZone", () => {
  test("follows London across the spring change", () => {
    expect([
      formatInZone(at("2026-03-29T00:59:00Z"), CLOCK, "Europe/London"),
      formatInZone(at("2026-03-29T01:00:00Z"), CLOCK, "Europe/London"),
    ]).toEqual(["Sun 29 Mar 00:59", "Sun 29 Mar 02:00"]);
  });

  test("repeats the London hour across the autumn change", () => {
    expect([
      formatInZone(at("2026-10-25T00:30:00Z"), CLOCK, "Europe/London"),
      formatInZone(at("2026-10-25T01:30:00Z"), CLOCK, "Europe/London"),
    ]).toEqual(["Sun 25 Oct 01:30", "Sun 25 Oct 01:30"]);
  });

  test("follows New York across its own changes", () => {
    expect([
      formatInZone(at("2026-03-08T06:59:00Z"), CLOCK, "America/New_York"),
      formatInZone(at("2026-03-08T07:00:00Z"), CLOCK, "America/New_York"),
      formatInZone(at("2026-11-01T05:30:00Z"), CLOCK, "America/New_York"),
      formatInZone(at("2026-11-01T06:30:00Z"), CLOCK, "America/New_York"),
    ]).toEqual([
      "Sun 8 Mar 01:59",
      "Sun 8 Mar 03:00",
      "Sun 1 Nov 01:30",
      "Sun 1 Nov 01:30",
    ]);
  });

  test("puts one instant on different days and years by zone", () => {
    const newYear = at("2027-01-01T03:00:00Z");
    expect([
      formatInZone(newYear, "EEEE d MMMM yyyy", "Europe/London"),
      formatInZone(newYear, "EEEE d MMMM yyyy", "America/New_York"),
      formatInZone(
        at("2026-10-21T00:00:00Z"),
        "MMM d, yyyy 'at' h:mm a",
        "UTC"
      ),
    ]).toEqual([
      "Friday 1 January 2027",
      "Thursday 31 December 2026",
      "Oct 21, 2026 at 12:00 AM",
    ]);
  });

  test("throws for a zone that does not exist", () => {
    expect(() =>
      formatInZone(at("2026-10-21T00:00:00Z"), CLOCK, "Not/AZone")
    ).toThrow(RangeError);
  });
});

describe("zoneAbbreviation", () => {
  test("names the zone in force at the instant", () => {
    expect([
      zoneAbbreviation(at("2026-03-29T00:59:00Z"), "Europe/London"),
      zoneAbbreviation(at("2026-03-29T01:00:00Z"), "Europe/London"),
      zoneAbbreviation(at("2026-11-01T05:30:00Z"), "America/New_York"),
      zoneAbbreviation(at("2026-11-01T06:30:00Z"), "America/New_York"),
    ]).toEqual(["GMT", "GMT+1", "EDT", "EST"]);
  });
});

describe("formatInZone matches date-fns format in a zone", () => {
  const patterns = [
    "EEE",
    "EEEE",
    "EEE d MMM",
    "EEE, MMM d",
    "EEE h:mm a",
    "EEEE d MMMM yyyy",
    "EEEE do MMMM yyyy",
    "HH:mm",
    "h:mm",
    "h:mm a",
    "h:mmaaa",
    "haaa",
    "d MMM",
    "d MMM yyyy",
    "d MMMM yyyy",
    "do MMMM",
    "mm",
  ];
  const zones = [
    undefined,
    "UTC",
    "Europe/London",
    "America/New_York",
    "Asia/Kolkata",
  ];
  const instants = [
    at("2026-03-29T00:59:00Z"),
    at("2026-03-29T01:00:00Z"),
    at("2026-10-25T01:30:00Z"),
    at("2027-01-01T03:00:00Z"),
    Date.UTC(2026, 10, 5, 23, 45),
  ];
  test("for every pattern, zone and instant the app formats", () => {
    for (const pattern of patterns) {
      for (const zone of zones) {
        for (const instant of instants) {
          expect(formatInZone(instant, pattern, zone)).toBe(
            format(instant, pattern, {
              in: zone === undefined ? undefined : tz(zone),
            })
          );
        }
      }
    }
  });
});

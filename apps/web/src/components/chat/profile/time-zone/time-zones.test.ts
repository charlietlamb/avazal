import { describe, expect, test } from "bun:test";
import {
  matchingZones,
  zoneOptions,
} from "@/components/chat/profile/time-zone/time-zones";

const WINTER = new Date("2026-01-15T12:00:00Z");
const options = zoneOptions(WINTER, "Europe/London");
const ids = (query: string) =>
  matchingZones(options, query).map((option) => option.id);

describe("time zone options", () => {
  test("run west to east with each zone's offset and city", () => {
    const zones = options.map((option) => option.id);
    expect(zones.indexOf("America/New_York")).toBeLessThan(
      zones.indexOf("Europe/London")
    );
    expect(zones.indexOf("Europe/London")).toBeLessThan(
      zones.indexOf("Asia/Tokyo")
    );
    expect(options.find((option) => option.id === "America/New_York")).toEqual(
      expect.objectContaining({ city: "New York", offset: "GMT-5" })
    );
  });

  test("match by city, zone name or offset, word by word", () => {
    expect(ids("new york")).toContain("America/New_York");
    expect(ids("eastern standard")).toContain("America/New_York");
    expect(ids("gmt+9")).toContain("Asia/Tokyo");
    expect(ids("zzz")).toEqual([]);
  });

  test("keep a zone Slack saved under an older name", () => {
    expect(
      zoneOptions(WINTER, "Asia/Katmandu").map((option) => option.id)
    ).toContain("Asia/Katmandu");
  });
});

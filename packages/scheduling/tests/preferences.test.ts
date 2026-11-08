import { describe, expect, test } from "bun:test";
import {
  SchedulingPreferences,
  TimeZone,
} from "@avazal/schema/calendar/scheduling";
import { Either, Option, Schema } from "effect";
import {
  defaultPreferences,
  fallbackTimeZone,
} from "../src/domain/default-preferences";

const zone = Schema.decodeUnknownEither(TimeZone);
const preferences = Schema.decodeUnknownEither(SchedulingPreferences);

describe("defaultPreferences", () => {
  test("weekdays 9 to 5, 30 minute meetings, 10 minute buffer, 4 hours notice, holds free", () => {
    const defaults = defaultPreferences(
      Schema.decodeSync(TimeZone)("Europe/London")
    );
    expect(defaults as unknown).toEqual({
      timeZone: "Europe/London",
      workingHours: [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
      ].map((day) => ({ day, start: 540, end: 1020 })),
      focusBlocks: [],
      meetingMinutes: 30,
      bufferMinutes: 10,
      minimumNoticeMinutes: 240,
      holds: "free",
    });
    expect(Either.isRight(preferences(defaults))).toBe(true);
  });
});

describe("TimeZone", () => {
  test("accepts IANA zones and rejects abbreviations", () => {
    expect(Either.isRight(zone("America/Los_Angeles"))).toBe(true);
    expect(Either.isRight(zone("UTC"))).toBe(true);
    expect(Either.isLeft(zone("EST"))).toBe(true);
    expect(Either.isLeft(zone("Mars/Olympus"))).toBe(true);
  });
});

describe("SchedulingPreferences", () => {
  test("keeps split days and rejects a range that ends before it starts", () => {
    const base = defaultPreferences(Schema.decodeSync(TimeZone)("UTC"));
    const split = {
      ...base,
      workingHours: [
        { day: "monday", start: 540, end: 720 },
        { day: "monday", start: 840, end: 1080 },
      ],
    };
    expect(Either.isRight(preferences(split))).toBe(true);
    expect(
      Either.isLeft(
        preferences({
          ...base,
          focusBlocks: [{ day: "wednesday", start: 720, end: 540 }],
        })
      )
    ).toBe(true);
  });
});

describe("fallbackTimeZone", () => {
  const tz = Schema.decodeSync(TimeZone);
  test("prefers the primary calendar, then the browser, then UTC", () => {
    expect(
      fallbackTimeZone(
        Option.some(tz("Asia/Tokyo")),
        Option.some(tz("Europe/Paris"))
      )
    ).toBe(tz("Asia/Tokyo"));
    expect(
      fallbackTimeZone(Option.none(), Option.some(tz("Europe/Paris")))
    ).toBe(tz("Europe/Paris"));
    expect(fallbackTimeZone(Option.none(), Option.none())).toBe(tz("UTC"));
  });
});

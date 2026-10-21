import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "./mail";

const isTimeZone = (zone: string) => {
  if (zone !== "UTC" && !zone.includes("/")) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const TimeZone = Schema.String.pipe(
  Schema.filter(isTimeZone, {
    message: () => "Use an IANA time zone such as Europe/London",
  }),
  Schema.brand("TimeZone")
);
export type TimeZone = typeof TimeZone.Type;

export const Weekday = Schema.Literal(
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday"
);
export type Weekday = typeof Weekday.Type;

const MinuteOfDay = Schema.Int.pipe(Schema.between(0, 24 * 60));

export const WeeklyRange = Schema.Struct({
  day: Weekday,
  start: MinuteOfDay,
  end: MinuteOfDay,
}).pipe(
  Schema.filter((range) => range.end > range.start, {
    message: () => "End time must be after the start time",
  })
);
export type WeeklyRange = typeof WeeklyRange.Type;

export const WorkingHours = Schema.Array(WeeklyRange);
export const FocusBlocks = Schema.Array(WeeklyRange);

export const HoldVisibility = Schema.Literal("free", "busy");
export type HoldVisibility = typeof HoldVisibility.Type;

export const SchedulingPreferences = Schema.Struct({
  timeZone: TimeZone,
  workingHours: WorkingHours,
  focusBlocks: FocusBlocks,
  meetingMinutes: Schema.Int.pipe(Schema.between(5, 8 * 60)),
  bufferMinutes: Schema.Int.pipe(Schema.between(0, 4 * 60)),
  minimumNoticeMinutes: Schema.Int.pipe(Schema.between(0, 14 * 24 * 60)),
  holds: HoldVisibility,
});
export type SchedulingPreferences = typeof SchedulingPreferences.Type;

export class SchedulingApi extends HttpApiGroup.make("scheduling")
  .add(
    HttpApiEndpoint.get("preferences", "/v1/scheduling/preferences")
      .setUrlParams(Schema.Struct({ timeZone: Schema.optional(TimeZone) }))
      .addSuccess(SchedulingPreferences)
  )
  .add(
    HttpApiEndpoint.put("updatePreferences", "/v1/scheduling/preferences")
      .setPayload(SchedulingPreferences)
      .addSuccess(SchedulingPreferences)
  )
  .add(
    HttpApiEndpoint.put(
      "rememberTimeZone",
      "/v1/scheduling/time-zone"
    ).setPayload(Schema.Struct({ timeZone: TimeZone }))
  )
  .middleware(Authentication) {}

import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ConfirmRequest, Hold, HoldRequest, HoldsUnavailable } from "./holds";
import { Authentication } from "./principal";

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

const WeeklyRanges = Schema.Array(WeeklyRange);

const MeetingMinutes = Schema.Int.pipe(Schema.between(5, 8 * 60));

export const HoldVisibility = Schema.Literal("free", "busy");
export type HoldVisibility = typeof HoldVisibility.Type;

export const SchedulingPreferences = Schema.Struct({
  timeZone: TimeZone,
  workingHours: WeeklyRanges,
  focusBlocks: WeeklyRanges,
  meetingMinutes: MeetingMinutes,
  bufferMinutes: Schema.Int.pipe(Schema.between(0, 4 * 60)),
  minimumNoticeMinutes: Schema.Int.pipe(Schema.between(0, 14 * 24 * 60)),
  holds: HoldVisibility,
});
export type SchedulingPreferences = typeof SchedulingPreferences.Type;

const DAY_MS = 86_400_000;
const MAX_WINDOW_DAYS = 31;

const Instant = Schema.transform(Schema.Date, Schema.Number, {
  strict: true,
  decode: (date) => date.getTime(),
  encode: (millis) => new Date(millis),
});

export const Interval = Schema.Struct({ start: Instant, end: Instant }).pipe(
  Schema.filter((range) => range.end > range.start, {
    message: () => "End must be after the start",
  })
);
export type Interval = typeof Interval.Type;

export const RejectionReason = Schema.Literal(
  "notice",
  "excludedDay",
  "outsideHours",
  "busy",
  "focus",
  "buffer"
);
export type RejectionReason = typeof RejectionReason.Type;

export const Rejection = Schema.Struct({
  interval: Interval,
  reason: RejectionReason,
});
export type Rejection = typeof Rejection.Type;

export const SlotRequest = Schema.Struct({
  window: Interval.pipe(
    Schema.filter(
      (window) => window.end - window.start <= MAX_WINDOW_DAYS * DAY_MS,
      { message: () => `Ask for ${MAX_WINDOW_DAYS} days or fewer` }
    )
  ),
  durationMinutes: MeetingMinutes,
  excludedDays: Schema.optionalWith(Schema.Array(Weekday), {
    default: () => [],
  }),
  attendees: Schema.optionalWith(
    Schema.Array(Schema.String).pipe(Schema.maxItems(50)),
    { default: () => [] }
  ),
  theirTimeZone: Schema.optional(TimeZone),
  allowFocus: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
export type SlotRequest = typeof SlotRequest.Type;

export const SlotResult = Schema.Struct({
  slots: Schema.Array(Interval),
  rejected: Schema.Array(Rejection),
});
export type SlotResult = typeof SlotResult.Type;

export const Suggestion = Schema.Struct({
  ...SlotResult.fields,
  unknownAttendees: Schema.Array(Schema.String),
});
export type Suggestion = typeof Suggestion.Type;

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
  .add(
    HttpApiEndpoint.post("suggest", "/v1/scheduling/suggest")
      .setPayload(SlotRequest)
      .addSuccess(Suggestion)
  )
  .add(
    HttpApiEndpoint.post("hold", "/v1/scheduling/holds")
      .setPayload(HoldRequest)
      .addSuccess(Schema.Array(Hold))
      .addError(HoldsUnavailable)
  )
  .add(
    HttpApiEndpoint.post("confirm", "/v1/scheduling/confirm")
      .setPayload(ConfirmRequest)
      .addSuccess(Hold)
      .addError(HoldsUnavailable)
  )
  .add(
    HttpApiEndpoint.get("holds", "/v1/scheduling/holds")
      .setUrlParams(Schema.Struct({ draftId: Schema.String }))
      .addSuccess(Schema.Array(Hold))
  )
  .middleware(Authentication) {}

import { Schema } from "effect";
import { isIanaTimeZone } from "../time/time-zone";

export const TimeZone = Schema.String.pipe(
  Schema.filter(isIanaTimeZone, {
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
    identifier: "WeeklyRange",
  })
);
export type WeeklyRange = typeof WeeklyRange.Type;

const WeeklyRanges = Schema.Array(WeeklyRange);

const MeetingMinutes = Schema.Int.pipe(Schema.between(5, 8 * 60));

export const SchedulingPreferences = Schema.Struct({
  timeZone: TimeZone,
  workingHours: WeeklyRanges,
  focusBlocks: WeeklyRanges,
  meetingMinutes: MeetingMinutes,
  bufferMinutes: Schema.Int.pipe(Schema.between(0, 4 * 60)),
  minimumNoticeMinutes: Schema.Int.pipe(Schema.between(0, 14 * 24 * 60)),
}).annotations({
  identifier: "SchedulingPreferences",
  description:
    "Working hours, focus blocks and meeting defaults for scheduling.",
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

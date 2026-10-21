import { Schema } from "effect";
import { CalendarDate } from "./calendar";
import { ProposedSlot } from "./mail-ai";
import { TimeZone, Weekday } from "./scheduling";

export const MeetingRequest = Schema.Struct({
  durationMinutes: Schema.Int.pipe(Schema.between(5, 8 * 60)),
  window: Schema.Struct({ from: CalendarDate, to: CalendarDate }),
  excludedDays: Schema.Array(Weekday),
  attendees: Schema.Array(Schema.String),
  theirTimeZone: Schema.NullOr(TimeZone),
  confidence: Schema.Number.pipe(Schema.between(0, 1)),
});
export type MeetingRequest = typeof MeetingRequest.Type;

export const ProposedSlots = Schema.Struct({
  request: MeetingRequest,
  slots: Schema.Array(ProposedSlot),
  taken: Schema.Array(ProposedSlot),
  computedAt: Schema.Date,
});
export type ProposedSlots = typeof ProposedSlots.Type;

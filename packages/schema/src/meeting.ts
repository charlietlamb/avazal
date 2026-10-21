import { Schema } from "effect";
import { TimeZone, Weekday } from "./scheduling";

export const LocalDate = Schema.String.pipe(
  Schema.pattern(/^\d{4}-\d{2}-\d{2}$/)
);

export const MeetingRequest = Schema.Struct({
  durationMinutes: Schema.Int.pipe(Schema.between(5, 8 * 60)),
  window: Schema.Struct({ from: LocalDate, to: LocalDate }),
  excludedDays: Schema.Array(Weekday),
  attendees: Schema.Array(Schema.String),
  theirTimeZone: Schema.NullOr(TimeZone),
  confidence: Schema.Number.pipe(Schema.between(0, 1)),
});
export type MeetingRequest = typeof MeetingRequest.Type;

export const ProposedSlot = Schema.Struct({
  start: Schema.Date,
  end: Schema.Date,
  label: Schema.String,
});
export type ProposedSlot = typeof ProposedSlot.Type;

export const ProposedSlots = Schema.Struct({
  request: MeetingRequest,
  slots: Schema.Array(ProposedSlot),
  taken: Schema.Array(ProposedSlot),
  computedAt: Schema.Date,
  eventsVersion: Schema.String,
});
export type ProposedSlots = typeof ProposedSlots.Type;

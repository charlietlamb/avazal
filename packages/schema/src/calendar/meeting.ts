import { Schema } from "effect";
import { MeetingAcceptance, ProposedSlot } from "../mail/ai";
import { CalendarDate } from "./calendar";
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

export const StoredAcceptance = Schema.Struct({
  ...MeetingAcceptance.fields,
  request: MeetingRequest,
});
export type StoredAcceptance = typeof StoredAcceptance.Type;

export const ProposedSlots = Schema.Struct({
  request: MeetingRequest,
  slots: Schema.Array(ProposedSlot),
  taken: Schema.Array(ProposedSlot),
  computedAt: Schema.Date,
});
export type ProposedSlots = typeof ProposedSlots.Type;

export const SlotReply = Schema.Struct({
  kind: Schema.Literal("accepted", "counter", "declined", "unclear"),
  slotId: Schema.NullOr(Schema.String),
  request: Schema.NullOr(MeetingRequest),
});
export type SlotReply = typeof SlotReply.Type;

export const Acceptance = Schema.Union(
  Schema.TaggedStruct("Accepted", { slotId: Schema.String }),
  Schema.TaggedStruct("CounterProposed", { request: MeetingRequest }),
  Schema.TaggedStruct("Declined", {}),
  Schema.TaggedStruct("Unclear", {})
);
export type Acceptance = typeof Acceptance.Type;

import { Schema } from "effect";

export const MarkKind = Schema.Literal(
  "done",
  "not_mine",
  "not_ask",
  "snoozed"
);
export type MarkKind = typeof MarkKind.Type;

export const MarkFields = {
  mark: MarkKind,
  until: Schema.optional(Schema.DateTimeUtc),
};

export const untilIffSnoozed = (value: {
  readonly mark: MarkKind;
  readonly until?: unknown;
}) =>
  (value.mark === "snoozed") === (value.until !== undefined) ||
  "until is required when snoozing and not allowed otherwise";

export const Mark = Schema.Struct(MarkFields).pipe(
  Schema.filter(untilIffSnoozed)
);
export type Mark = typeof Mark.Type;

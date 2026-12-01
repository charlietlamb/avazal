import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { RecipientLine } from "../mail/sending/recipient";

export const Meeting = Schema.Struct({
  start: Schema.Date,
  end: Schema.Date,
});
export type Meeting = typeof Meeting.Type;

export const ConfirmRequest = Schema.Struct({
  draftId: Schema.String.annotations({
    description: "A meeting draft. From meetings_get or availability_find.",
  }),
  force: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  attendees: Schema.Array(RecipientLine).pipe(
    Schema.minItems(1),
    Schema.maxItems(50)
  ),
});
export type ConfirmRequest = typeof ConfirmRequest.Type;

export class MeetingUnavailable extends Schema.TaggedError<MeetingUnavailable>()(
  "MeetingUnavailable",
  { reason: Schema.Literal("NoDraft", "NoCalendar", "Conflict") },
  HttpApiSchema.annotations({ status: 409 })
) {}

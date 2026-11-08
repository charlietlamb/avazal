import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { RecipientLine } from "../mail/sending/recipient";

export const LiveHoldState = Schema.Literal("Requested", "Held");
export type LiveHoldState = typeof LiveHoldState.Type;

export const isLiveHold = Schema.is(LiveHoldState);

export const HoldStateTag = Schema.Literal(
  ...LiveHoldState.literals,
  "Failed",
  "Confirmed",
  "Released",
  "Expired"
);
export type HoldStateTag = typeof HoldStateTag.Type;

export const HoldExpiry = Schema.Literal("1d", "3d", "1w");
export type HoldExpiry = typeof HoldExpiry.Type;

export const Hold = Schema.Struct({
  id: Schema.String,
  start: Schema.Date,
  end: Schema.Date,
  label: Schema.String,
  state: HoldStateTag,
  expiresAt: Schema.Date,
});
export type Hold = typeof Hold.Type;

export const HoldRequest = Schema.Struct({
  draftId: Schema.String,
  expiry: HoldExpiry,
});
export type HoldRequest = typeof HoldRequest.Type;

export const ConfirmRequest = Schema.Struct({
  draftId: Schema.String,
  force: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  attendees: Schema.Array(RecipientLine).pipe(
    Schema.minItems(1),
    Schema.maxItems(50)
  ),
});
export type ConfirmRequest = typeof ConfirmRequest.Type;

export class HoldsUnavailable extends Schema.TaggedError<HoldsUnavailable>()(
  "HoldsUnavailable",
  {
    reason: Schema.Literal(
      "NoDraft",
      "NoTimes",
      "NoCalendar",
      "Changed",
      "Conflict"
    ),
  },
  HttpApiSchema.annotations({ status: 409 })
) {}

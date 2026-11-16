import { Schema } from "effect";
import { ExternalId } from "../ids";

export const ConnectInvitationState = Schema.Literal(
  "awaitingAcceptance",
  "awaitingApproval",
  "connected",
  "declined",
  "expired",
  "revoked",
  "requested",
  "denied",
  "unknown"
);
export type ConnectInvitationState = typeof ConnectInvitationState.Type;

export const ConnectReviewState = Schema.Literal(
  "approved",
  "declined",
  "waiting"
);
export type ConnectReviewState = typeof ConnectReviewState.Type;

const ConnectTeam = Schema.Struct({
  id: ExternalId,
  name: Schema.String,
  domain: Schema.NullOr(Schema.String),
});

const ConnectPerson = Schema.Struct({
  id: ExternalId,
  name: Schema.String,
  email: Schema.NullOr(Schema.String),
  avatarUrl: Schema.NullOr(Schema.String),
});
export type ConnectPerson = typeof ConnectPerson.Type;

export const ConnectAcceptance = Schema.Struct({
  team: ConnectTeam,
  person: Schema.NullOr(ConnectPerson),
  acceptedAt: Schema.NullOr(Schema.Number),
  state: ConnectInvitationState,
  reviews: Schema.Array(
    Schema.Struct({ team: ConnectTeam, state: ConnectReviewState })
  ),
});
export type ConnectAcceptance = typeof ConnectAcceptance.Type;

export const ConnectInvitation = Schema.Struct({
  id: ExternalId,
  direction: Schema.Literal("incoming", "outgoing"),
  kind: Schema.Literal("channel", "dm"),
  state: ConnectInvitationState,
  channel: Schema.NullOr(
    Schema.Struct({ id: ExternalId, name: Schema.NullOr(Schema.String) })
  ),
  team: ConnectTeam,
  invitedBy: Schema.NullOr(ConnectPerson),
  introducedBy: Schema.NullOr(ConnectPerson),
  recipientEmail: Schema.NullOr(Schema.String),
  viaLink: Schema.Boolean,
  postingOnly: Schema.NullOr(Schema.Boolean),
  message: Schema.NullOr(Schema.String),
  sentAt: Schema.NullOr(Schema.Number),
  expiresAt: Schema.NullOr(Schema.Number),
  acceptances: Schema.Array(ConnectAcceptance),
});
export type ConnectInvitation = typeof ConnectInvitation.Type;

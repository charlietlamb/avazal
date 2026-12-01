import { Schema } from "effect";
import { ExternalId, SlackMemberId } from "../ids";

export const ConnectRecovery = Schema.Literal(
  "installSlackConnect",
  "reconnectSlackConnect",
  "reconnectSlack"
);
const InviteId = ExternalId.pipe(Schema.pattern(/^I[A-Z0-9]+$/));
const TeamId = ExternalId.pipe(Schema.pattern(/^[TE][A-Z0-9]+$/));
export const ConnectCommand = Schema.Union(
  Schema.TaggedStruct("Invite", {
    channelId: ExternalId,
    recipient: Schema.Union(
      Schema.TaggedStruct("Email", {
        email: Schema.String.pipe(
          Schema.pattern(/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/),
          Schema.maxLength(254)
        ),
      }),
      Schema.TaggedStruct("Member", { memberId: SlackMemberId })
    ),
    externalLimited: Schema.Boolean,
  }),
  Schema.TaggedStruct("Accept", {
    inviteId: InviteId,
    channelName: Schema.String.pipe(Schema.pattern(/^[a-z0-9_-]{1,80}$/)),
    isPrivate: Schema.Boolean,
  }),
  Schema.TaggedStruct("Approve", {
    inviteId: InviteId,
    targetTeam: Schema.optional(TeamId),
  }),
  Schema.TaggedStruct("Decline", {
    inviteId: InviteId,
    targetTeam: Schema.optional(TeamId),
  })
);
export type ConnectCommand = typeof ConnectCommand.Type;
export const ConnectInvite = Schema.Struct({
  id: ExternalId,
  direction: Schema.Literal("incoming", "outgoing"),
  status: Schema.String,
  channelId: Schema.NullOr(ExternalId),
  channelName: Schema.NullOr(Schema.String),
  invitingTeamId: ExternalId,
  invitingTeamName: Schema.String,
  canAccept: Schema.Boolean,
  pendingTeams: Schema.Array(
    Schema.Struct({ id: ExternalId, name: Schema.String })
  ),
});
export type ConnectInvite = typeof ConnectInvite.Type;
export const ConnectInvites = Schema.Struct({
  canInvite: Schema.Boolean,
  invites: Schema.Array(ConnectInvite),
  nextCursor: Schema.NullOr(Schema.String),
});
export type ConnectInvites = typeof ConnectInvites.Type;
export const ConnectResult = Schema.Struct({
  inviteId: ExternalId,
  channelId: Schema.NullOr(ExternalId),
  state: Schema.Literal("sent", "accepted", "approved", "declined"),
});
export type ConnectResult = typeof ConnectResult.Type;

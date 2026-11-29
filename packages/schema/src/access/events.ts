import { Schema } from "effect";
import { AgentId, UserId } from "../principal";
import { AccessEventId, GrantId } from "./ids";

export const AccessAction = Schema.Literal("granted", "revoked", "viewed");
export type AccessAction = typeof AccessAction.Type;

export const ViewSource = Schema.Struct({
  teamId: Schema.optional(Schema.String),
  referralCode: Schema.optional(Schema.String),
});
export type ViewSource = typeof ViewSource.Type;

export const AccessEvent = Schema.Struct({
  id: AccessEventId,
  action: AccessAction,
  objectId: Schema.String,
  actorUserId: Schema.NullOr(UserId),
  actorAgentId: Schema.NullOr(AgentId),
  grantId: Schema.NullOr(GrantId),
  source: Schema.NullOr(ViewSource),
  at: Schema.DateFromSelf,
});
export type AccessEvent = typeof AccessEvent.Type;

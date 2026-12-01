import { Schema } from "effect";
import { Member, Usergroup } from "../chat";
import { SlackMemberId } from "../ids";

export const UsergroupPage = Schema.Struct({
  usergroups: Schema.Array(Usergroup),
  members: Schema.Array(Member),
});
export type UsergroupPage = typeof UsergroupPage.Type;

export const Affinity = Schema.Struct({
  key: Schema.String,
  score: Schema.Number,
});
export type Affinity = typeof Affinity.Type;

export const DndRequest = Schema.Struct({ until: Schema.NullOr(Schema.Date) });
export type DndRequest = typeof DndRequest.Type;

export const ManualPresence = Schema.Literal("auto", "away");
export type ManualPresence = typeof ManualPresence.Type;

export const PresenceRequest = Schema.Struct({ state: ManualPresence });
export type PresenceRequest = typeof PresenceRequest.Type;

export const ProfileRequest = Schema.Struct({
  name: Schema.optional(Schema.String.pipe(Schema.minLength(1))),
  displayName: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  pronouns: Schema.optional(Schema.String),
});
export type ProfileRequest = typeof ProfileRequest.Type;

export const ResolveMembersRequest = Schema.Struct({
  memberIds: Schema.Array(SlackMemberId).pipe(Schema.maxItems(100)),
});
export type ResolveMembersRequest = typeof ResolveMembersRequest.Type;

export const ResolveMembersResult = Schema.Struct({
  queued: Schema.NonNegativeInt,
});

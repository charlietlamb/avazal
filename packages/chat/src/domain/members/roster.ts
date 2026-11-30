import { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { Schema } from "effect";

const RosterMember = Schema.Struct({
  id: Schema.String,
  isGuest: Schema.Boolean,
  orgExternalId: Schema.NullOr(Schema.String),
});

const RosterPlace = Schema.Struct({
  conversationId: Schema.String,
  kind: ConversationKind,
  members: Schema.Array(RosterMember),
  shared: SharedState,
});

export const RosterSnapshot = Schema.Struct({
  homeOrg: Schema.String,
  places: Schema.ReadonlyMap({ key: Schema.String, value: RosterPlace }),
});
export type RosterSnapshot = typeof RosterSnapshot.Type;

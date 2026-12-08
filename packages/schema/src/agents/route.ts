import { Schema } from "effect";
import { AgentIdentityId, IdentityAudience } from "./identity";

export const RoutableIdentity = Schema.Struct({
  id: AgentIdentityId,
  name: Schema.String,
  handle: Schema.String,
  audience: IdentityAudience,
  ownerUserId: Schema.String.pipe(Schema.brand("UserId")),
});
export type RoutableIdentity = typeof RoutableIdentity.Type;

export const WakeKind = Schema.Literal("Mention", "Reply", "DirectMessage");
export type WakeKind = typeof WakeKind.Type;

export const Route = Schema.Union(
  Schema.TaggedStruct("None", {}),
  Schema.TaggedStruct("Wake", {
    identityId: AgentIdentityId,
    prompt: Schema.String,
    kind: WakeKind,
    addressed: Schema.Boolean,
  }),
  Schema.TaggedStruct("Ask", { candidates: Schema.Array(AgentIdentityId) })
);
export type Route = typeof Route.Type;

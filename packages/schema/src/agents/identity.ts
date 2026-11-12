import { Schema } from "effect";
import { ConversationId } from "../chat/ids";
import { AgentScopes } from "./agent-scopes";

export const AgentIdentityId = Schema.TemplateLiteral("agid_", Schema.String)
  .pipe(Schema.brand("AgentIdentityId"))
  .annotations({ identifier: "AgentIdentityId" });
export type AgentIdentityId = typeof AgentIdentityId.Type;

export const HANDLE_PATTERN = /^[a-z][a-z0-9-]{0,23}$/;
export const MAX_INSTRUCTIONS = 2000;

export const IdentityHandle = Schema.Lowercase.pipe(
  Schema.pattern(HANDLE_PATTERN, {
    message: () =>
      "Use 1 to 24 lowercase letters, numbers or dashes, starting with a letter.",
  })
);

export const IdentityName = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(40)
);

export const Persona = Schema.Struct({
  name: Schema.String,
  handle: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
  instructions: Schema.String,
});
export type Persona = typeof Persona.Type;

export const IdentityAudience = Schema.Literal("owner", "org");
export type IdentityAudience = typeof IdentityAudience.Type;

export const IdentityReach = Schema.Union(
  Schema.TaggedStruct("Owner", {}),
  Schema.TaggedStruct("Channels", {
    conversationIds: Schema.Array(ConversationId).pipe(Schema.minItems(1)),
  })
);
export type IdentityReach = typeof IdentityReach.Type;

export const IdentityDraft = Schema.Struct({
  name: IdentityName,
  handle: IdentityHandle,
  avatarUrl: Schema.NullOr(Schema.String.pipe(Schema.startsWith("https://"))),
  instructions: Schema.String.pipe(Schema.maxLength(MAX_INSTRUCTIONS)),
  permissions: AgentScopes,
  reach: IdentityReach,
  audience: IdentityAudience,
});
export type IdentityDraft = typeof IdentityDraft.Type;

export const IdentityPatch = Schema.Struct({
  name: Schema.optional(IdentityDraft.fields.name),
  handle: Schema.optional(IdentityDraft.fields.handle),
  avatarUrl: Schema.optional(IdentityDraft.fields.avatarUrl),
  instructions: Schema.optional(IdentityDraft.fields.instructions),
  permissions: Schema.optional(IdentityDraft.fields.permissions),
  reach: Schema.optional(IdentityDraft.fields.reach),
  audience: Schema.optional(IdentityDraft.fields.audience),
  enabled: Schema.optional(Schema.Boolean),
});
export type IdentityPatch = typeof IdentityPatch.Type;

export const AgentIdentity = Schema.Struct({
  ...IdentityDraft.fields,
  id: AgentIdentityId,
  ownerUserId: Schema.String,
  enabled: Schema.Boolean,
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
});
export type AgentIdentity = typeof AgentIdentity.Type;

export const personaOf = (identity: AgentIdentity): Persona => ({
  name: identity.name,
  handle: identity.handle,
  avatarUrl: identity.avatarUrl,
  instructions: identity.instructions,
});

export const reaches = (
  reach: IdentityReach | undefined,
  conversationId: ConversationId
) =>
  reach === undefined ||
  reach._tag === "Owner" ||
  reach.conversationIds.includes(conversationId);

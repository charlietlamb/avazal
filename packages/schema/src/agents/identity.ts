import { HarnessId } from "@avazal/harnesses/schema/harness";
import { Schema } from "effect";
import { ConversationId } from "../chat/ids";
import { profilePhotoDimensions } from "../chat/profile-photo";
import { randomCrockford } from "../ids/make-id";
import { PrefixedId } from "../ids/prefixed-id";
import { AgentScopes } from "./agent-scopes";
import { AgentConnectionId } from "./runs/ids";

export const AgentIdentityId = PrefixedId(
  "agid_",
  "AgentIdentityId",
  "Agent identity"
);
export type AgentIdentityId = typeof AgentIdentityId.Type;

export const AgentIdentityWireId = Schema.String.pipe(
  Schema.brand("AgentIdentityId")
);
export type AgentIdentityWireId = typeof AgentIdentityWireId.Type;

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

const PICTURE_LENGTH = 12;

export const IdentityPicture = Schema.String.pipe(
  Schema.pattern(/^[0-9a-hjkmnp-tv-z]{12}$/)
).annotations({ identifier: "IdentityPicture" });
export type IdentityPicture = typeof IdentityPicture.Type;

export const makePicture = randomCrockford(PICTURE_LENGTH);

export const PICTURES_PATH = "/v1/agents/pictures";

export const picturePath = (picture: IdentityPicture) =>
  `${PICTURES_PATH}/${picture}`;

export const IDENTITY_PHOTO_SIZE = 512;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export const IdentityPhoto = Schema.String.pipe(
  Schema.maxLength(4 * Math.ceil(MAX_PHOTO_BYTES / 3)),
  Schema.compose(Schema.Uint8ArrayFromBase64),
  Schema.filter(
    (bytes) => {
      const size = profilePhotoDimensions(bytes, "image/png");
      return (
        size?.width === IDENTITY_PHOTO_SIZE &&
        size.height === IDENTITY_PHOTO_SIZE
      );
    },
    { message: () => `Upload a ${IDENTITY_PHOTO_SIZE}px square PNG.` }
  )
).annotations({ identifier: "IdentityPhoto" });

export const Persona = Schema.Struct({
  identityId: AgentIdentityId,
  name: Schema.String,
  handle: Schema.String,
  avatarUrl: Schema.String,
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

export const IdentityScope = Schema.Literal("personal", "org");
export type IdentityScope = typeof IdentityScope.Type;

export const Fronts = Schema.Union(
  Schema.TaggedStruct("Keys", {}),
  Schema.TaggedStruct("Connection", { connectionId: AgentConnectionId }),
  Schema.TaggedStruct("Harness", { harness: HarnessId })
);
export type Fronts = typeof Fronts.Type;

export const Posting = Schema.Union(
  Schema.TaggedStruct("SharedBot", {}),
  Schema.TaggedStruct("AsOwner", {})
);
export type Posting = typeof Posting.Type;

export const ActingIdentity = Schema.Struct({
  persona: Persona,
  reach: IdentityReach,
  audience: IdentityAudience,
  posting: Posting,
  postAsOwnerFallback: Schema.Boolean,
});
export type ActingIdentity = typeof ActingIdentity.Type;

const IdentityFields = {
  name: IdentityName,
  handle: IdentityHandle,
  instructions: Schema.String.pipe(Schema.maxLength(MAX_INSTRUCTIONS)),
  permissions: AgentScopes,
  reach: IdentityReach,
  audience: IdentityAudience,
};

const IdentityModel = {
  scope: IdentityScope,
  fronts: Fronts,
  posting: Posting,
  postAsOwnerFallback: Schema.Boolean,
};

export const IdentityDraft = Schema.Struct({
  ...IdentityFields,
  scope: Schema.optional(IdentityScope),
  fronts: Schema.optional(Fronts),
  posting: Schema.optional(Posting),
  postAsOwnerFallback: Schema.optional(Schema.Boolean),
  picture: Schema.optional(IdentityPicture),
  photo: Schema.optional(IdentityPhoto),
});
export type IdentityDraft = typeof IdentityDraft.Type;

export const IdentityPatch = Schema.Struct({
  name: Schema.optional(IdentityDraft.fields.name),
  handle: Schema.optional(IdentityDraft.fields.handle),
  picture: IdentityDraft.fields.picture,
  photo: IdentityDraft.fields.photo,
  instructions: Schema.optional(IdentityDraft.fields.instructions),
  permissions: Schema.optional(IdentityDraft.fields.permissions),
  reach: Schema.optional(IdentityDraft.fields.reach),
  audience: Schema.optional(IdentityDraft.fields.audience),
  scope: IdentityDraft.fields.scope,
  fronts: IdentityDraft.fields.fronts,
  posting: IdentityDraft.fields.posting,
  postAsOwnerFallback: IdentityDraft.fields.postAsOwnerFallback,
  enabled: Schema.optional(Schema.Boolean),
});
export type IdentityPatch = typeof IdentityPatch.Type;

export const IdentityTransfer = Schema.Struct({
  fromName: Schema.String,
  byNewOwner: Schema.Boolean,
  at: Schema.Date,
});
export type IdentityTransfer = typeof IdentityTransfer.Type;

export const AgentIdentity = Schema.Struct({
  ...IdentityFields,
  ...IdentityModel,
  picture: IdentityPicture,
  uploaded: Schema.optional(Schema.Boolean),
  transfer: Schema.optionalWith(Schema.NullOr(IdentityTransfer), {
    default: () => null,
  }),
  id: AgentIdentityId,
  ownerUserId: Schema.String.pipe(Schema.brand("UserId")),
  enabled: Schema.Boolean,
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
});
export type AgentIdentity = typeof AgentIdentity.Type;

export const personaOf = (
  identity: AgentIdentity,
  origin: string
): Persona => ({
  identityId: identity.id,
  name: identity.name,
  handle: identity.handle,
  avatarUrl: new URL(picturePath(identity.picture), origin).href,
  instructions: identity.instructions,
});

export const actingOf = (
  identity: AgentIdentity,
  origin: string
): ActingIdentity => ({
  persona: personaOf(identity, origin),
  reach: identity.reach,
  audience: identity.audience,
  posting: identity.posting,
  postAsOwnerFallback: identity.postAsOwnerFallback,
});

export const speaksAsOwner = (
  identity: Pick<AgentIdentity, "scope" | "audience">
) => identity.scope === "personal" && identity.audience === "owner";

export const DEFAULT_MODEL: Schema.Struct.Type<typeof IdentityModel> = {
  scope: "personal",
  fronts: { _tag: "Keys" },
  posting: { _tag: "SharedBot" },
  postAsOwnerFallback: false,
};

export const modelProblem = (
  identity: Pick<
    AgentIdentity,
    "scope" | "audience" | "posting" | "postAsOwnerFallback"
  >
): string | null => {
  const asOwner =
    identity.posting._tag === "AsOwner" || identity.postAsOwnerFallback;
  if (asOwner && !speaksAsOwner(identity)) {
    return "Post as me is only for a personal identity that only you can prompt.";
  }
  return null;
};

const RESERVED_NAMES = ["slackbot", "avazal"];

export const nameLooksTaken = (name: string, people: readonly string[]) => {
  const wanted = name.trim().toLowerCase();
  return [...RESERVED_NAMES, ...people.map((person) => person.toLowerCase())]
    .map((taken) => taken.trim())
    .includes(wanted);
};

export interface FrontedRun {
  readonly connectionId: string | null;
  readonly harness: HarnessId;
}

const fronting = (identity: AgentIdentity, run: FrontedRun) =>
  identity.fronts._tag === "Connection"
    ? identity.fronts.connectionId === run.connectionId
    : identity.fronts._tag === "Harness" &&
      identity.fronts.harness === run.harness;

export const frontingIdentity = (
  identities: readonly AgentIdentity[],
  run: FrontedRun
): AgentIdentity | undefined => {
  const live = identities.filter(
    (identity) => identity.enabled && fronting(identity, run)
  );
  return (
    live.find((identity) => identity.fronts._tag === "Connection") ?? live[0]
  );
};

export const harnessIdentityId = (harness: HarnessId) =>
  AgentIdentityId.make(`agid_harness_${harness}`);

export const reaches = (
  reach: IdentityReach | undefined,
  conversationId: ConversationId
) =>
  reach === undefined ||
  reach._tag === "Owner" ||
  reach.conversationIds.includes(conversationId);

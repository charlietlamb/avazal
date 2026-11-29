import { Either, Schema } from "effect";
import { ChatWorkspaceId, ExternalId } from "../chat/ids";
import { type ActingIdentity, Persona } from "./identity";

export const BotCapabilities = Schema.Struct({
  post: Schema.Boolean,
  persona: Schema.Boolean,
  hear: Schema.Boolean,
  dm: Schema.Boolean,
});
export type BotCapabilities = typeof BotCapabilities.Type;

const NEEDS: Readonly<Record<keyof BotCapabilities, readonly string[]>> = {
  post: ["chat:write"],
  persona: ["chat:write", "chat:write.customize"],
  hear: ["app_mentions:read", "channels:history"],
  dm: ["im:history", "im:read", "im:write"],
};

export const botCapabilities = (scopes: readonly string[]): BotCapabilities => {
  const has = (needed: readonly string[]) =>
    needed.every((scope) => scopes.includes(scope));
  return {
    post: has(NEEDS.post),
    persona: has(NEEDS.persona),
    hear: has(NEEDS.hear),
    dm: has(NEEDS.dm),
  };
};

export const missingBotScopes = (scopes: readonly string[]) => [
  ...new Set(
    Object.values(NEEDS)
      .flat()
      .filter((scope) => !scopes.includes(scope))
  ),
];

export const BotStatus = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  installed: Schema.Boolean,
  reinstall: Schema.Boolean,
  capabilities: BotCapabilities,
  missingScopes: Schema.Array(Schema.String),
});
export type BotStatus = typeof BotStatus.Type;

const NO_BOT: BotCapabilities = {
  post: false,
  persona: false,
  hear: false,
  dm: false,
};

export const botStatus = (
  workspaceId: ChatWorkspaceId,
  scopes: readonly string[] | null
): BotStatus => {
  const capabilities = scopes === null ? NO_BOT : botCapabilities(scopes);
  const missingScopes = scopes === null ? [] : missingBotScopes(scopes);
  return {
    workspaceId,
    installed: scopes !== null,
    reinstall: scopes !== null && missingScopes.length > 0,
    capabilities,
    missingScopes,
  };
};

export const PostingPlan = Schema.Union(
  Schema.TaggedStruct("Persona", { persona: Persona }),
  Schema.TaggedStruct("Plain", { persona: Persona, ownerId: ExternalId }),
  Schema.TaggedStruct("AsOwner", { persona: Persona })
);
export type PostingPlan = typeof PostingPlan.Type;
export type PostingRung = PostingPlan["_tag"];

export type PostingRefusal = "install" | "reinstall";

const LADDER: readonly PostingRung[] = ["Persona", "Plain", "AsOwner"];

const allowed = (
  rung: PostingRung,
  identity: ActingIdentity,
  capabilities: BotCapabilities | null
) => {
  switch (rung) {
    case "Persona":
      return capabilities?.persona === true;
    case "Plain":
      return capabilities?.post === true;
    default:
      return identity.postAsOwnerFallback;
  }
};

const planOf = (
  rung: PostingRung,
  identity: ActingIdentity,
  ownerId: ExternalId
): PostingPlan =>
  rung === "Plain"
    ? { _tag: rung, persona: identity.persona, ownerId }
    : { _tag: rung, persona: identity.persona };

export const planPosting = (
  identity: ActingIdentity,
  capabilities: BotCapabilities | null,
  ownerId: ExternalId,
  below?: PostingRung
): Either.Either<PostingPlan, PostingRefusal> => {
  if (identity.posting._tag === "AsOwner") {
    return below === undefined
      ? Either.right(planOf("AsOwner", identity, ownerId))
      : Either.left("reinstall");
  }
  const start = below === undefined ? 0 : LADDER.indexOf(below) + 1;
  const rung = LADDER.slice(start).find((candidate) =>
    allowed(candidate, identity, capabilities)
  );
  if (rung !== undefined) {
    return Either.right(planOf(rung, identity, ownerId));
  }
  return Either.left(capabilities === null ? "install" : "reinstall");
};

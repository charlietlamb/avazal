import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import {
  type AgentIdentity,
  type IdentityAudience,
  type IdentityDraft,
  type IdentityReach,
  makePicture,
} from "@avazal/schema/agents/identity";
import { DEFAULT_IDENTITY_SCOPES } from "@avazal/schema/agents/pick-identity";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";

export interface IdentityFormValues {
  readonly audience: IdentityAudience;
  readonly conversationIds: readonly ConversationId[];
  readonly enabled: boolean;
  readonly handle: string;
  readonly instructions: string;
  readonly name: string;
  readonly permissions: AgentScope[];
  readonly photo: string | undefined;
  readonly picture: string;
  readonly reach: IdentityReach["_tag"];
}

export const formValues = (
  identity: AgentIdentity | undefined
): IdentityFormValues => ({
  audience: identity?.audience ?? "owner",
  conversationIds:
    identity?.reach._tag === "Channels" ? identity.reach.conversationIds : [],
  enabled: identity?.enabled ?? true,
  handle: identity?.handle ?? "",
  instructions: identity?.instructions ?? "",
  name: identity?.name ?? "",
  permissions: [...(identity?.permissions ?? DEFAULT_IDENTITY_SCOPES)],
  photo: undefined,
  picture: identity?.picture ?? Effect.runSync(makePicture),
  reach: identity?.reach._tag ?? "Owner",
});

const reachOf = (values: IdentityFormValues): IdentityReach => {
  const [first, ...rest] = values.conversationIds;
  return values.reach === "Channels" && first !== undefined
    ? { _tag: "Channels", conversationIds: [first, ...rest] }
    : { _tag: "Owner" };
};

const PHOTO_DATA_URL = "data:image/png;base64,";

const photoBytes = Schema.decodeSync(Schema.Uint8ArrayFromBase64);

export const toDraft = (
  values: IdentityFormValues
): IdentityDraft & { readonly enabled: boolean } => ({
  audience: values.audience,
  enabled: values.enabled,
  handle: values.handle,
  instructions: values.instructions.trim(),
  name: values.name.trim(),
  permissions: values.permissions as IdentityDraft["permissions"],
  picture: values.picture,
  ...(values.photo === undefined
    ? {}
    : { photo: photoBytes(values.photo.slice(PHOTO_DATA_URL.length)) }),
  reach: reachOf(values),
});

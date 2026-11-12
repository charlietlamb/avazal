import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import type {
  AgentIdentity,
  IdentityAudience,
  IdentityDraft,
  IdentityReach,
} from "@avazal/schema/agents/identity";
import type { ConversationId } from "@avazal/schema/chat/ids";

const DEFAULT_IDENTITY_SCOPES: readonly AgentScope[] = [
  "chat:read",
  "chat:write",
  "search:read",
];

export interface IdentityFormValues {
  readonly audience: IdentityAudience;
  readonly avatarUrl: string;
  readonly conversationIds: readonly ConversationId[];
  readonly enabled: boolean;
  readonly handle: string;
  readonly instructions: string;
  readonly name: string;
  readonly permissions: AgentScope[];
  readonly reach: IdentityReach["_tag"];
}

export const formValues = (
  identity: AgentIdentity | undefined
): IdentityFormValues => ({
  audience: identity?.audience ?? "owner",
  avatarUrl: identity?.avatarUrl ?? "",
  conversationIds:
    identity?.reach._tag === "Channels" ? identity.reach.conversationIds : [],
  enabled: identity?.enabled ?? true,
  handle: identity?.handle ?? "",
  instructions: identity?.instructions ?? "",
  name: identity?.name ?? "",
  permissions: [...(identity?.permissions ?? DEFAULT_IDENTITY_SCOPES)],
  reach: identity?.reach._tag ?? "Owner",
});

const reachOf = (values: IdentityFormValues): IdentityReach => {
  const [first, ...rest] = values.conversationIds;
  return values.reach === "Channels" && first !== undefined
    ? { _tag: "Channels", conversationIds: [first, ...rest] }
    : { _tag: "Owner" };
};

export const toDraft = (
  values: IdentityFormValues
): IdentityDraft & { readonly enabled: boolean } => {
  const avatarUrl = values.avatarUrl.trim();
  return {
    audience: values.audience,
    avatarUrl: avatarUrl === "" ? null : avatarUrl,
    enabled: values.enabled,
    handle: values.handle,
    instructions: values.instructions.trim(),
    name: values.name.trim(),
    permissions: values.permissions as IdentityDraft["permissions"],
    reach: reachOf(values),
  };
};

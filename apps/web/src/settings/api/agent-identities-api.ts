import {
  type CreateAgentKey,
  CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import {
  AgentIdentity,
  type AgentIdentityId,
  IdentityDraft,
  IdentityPatch,
} from "@avazal/schema/agents/identity";
import { IDENTITIES_PATH } from "@avazal/schema/agents/identity-api";
import { BotStatus } from "@avazal/schema/agents/identity-posting";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const one = (identityId: AgentIdentityId) =>
  `${IDENTITIES_PATH}/${encodeURIComponent(identityId)}`;

export const fetchAgentIdentities = (signal?: AbortSignal) =>
  requestJson(Schema.Array(AgentIdentity), IDENTITIES_PATH, { signal });

export const fetchBotStatus = (signal?: AbortSignal) =>
  requestJson(Schema.Array(BotStatus), "/v1/agents/bot", { signal });

export const createAgentIdentity = (body: IdentityDraft) =>
  requestJson(
    AgentIdentity,
    IDENTITIES_PATH,
    jsonBody("POST", Schema.encodeSync(IdentityDraft)(body))
  );

export const updateAgentIdentity = ({
  identityId,
  patch,
}: {
  readonly identityId: AgentIdentityId;
  readonly patch: IdentityPatch;
}) =>
  requestJson(
    AgentIdentity,
    one(identityId),
    jsonBody("PATCH", Schema.encodeSync(IdentityPatch)(patch))
  );

export const removeAgentIdentity = async (identityId: AgentIdentityId) => {
  await request(one(identityId), { method: "DELETE" });
};

export const createIdentityKey = ({
  identityId,
  body,
}: {
  readonly identityId: AgentIdentityId;
  readonly body: typeof CreateAgentKey.Type;
}) =>
  requestJson(
    CreatedAgentKey,
    `${one(identityId)}/keys`,
    jsonBody("POST", body)
  );

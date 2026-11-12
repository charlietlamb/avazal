import {
  type CreateAgentKey,
  CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import {
  AgentIdentity,
  type AgentIdentityId,
  type IdentityDraft,
  type IdentityPatch,
} from "@avazal/schema/agents/identity";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const ROOT = "/v1/agents/identities";
const one = (identityId: AgentIdentityId) =>
  `${ROOT}/${encodeURIComponent(identityId)}`;

export const fetchAgentIdentities = (signal?: AbortSignal) =>
  requestJson(Schema.Array(AgentIdentity), ROOT, { signal });

export const createAgentIdentity = (body: IdentityDraft) =>
  requestJson(AgentIdentity, ROOT, jsonBody("POST", body));

export const updateAgentIdentity = ({
  identityId,
  patch,
}: {
  readonly identityId: AgentIdentityId;
  readonly patch: IdentityPatch;
}) => requestJson(AgentIdentity, one(identityId), jsonBody("PATCH", patch));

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

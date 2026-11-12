import {
  AGENT_KEYS_PATH,
  AgentKey,
  type AgentKeyId,
  type CreateAgentKey,
  CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const ROOT = AGENT_KEYS_PATH;

export const fetchAgentKeys = (signal?: AbortSignal) =>
  requestJson(Schema.Array(AgentKey), ROOT, { signal });

export const createAgentKey = (body: CreateAgentKey) =>
  requestJson(CreatedAgentKey, ROOT, jsonBody("POST", body));

export const revokeAgentKey = async (keyId: AgentKeyId) => {
  await request(`${ROOT}/${encodeURIComponent(keyId)}`, { method: "DELETE" });
};

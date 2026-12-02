import {
  AGENT_APPS_PATH,
  AgentApp,
  type AgentAppId,
} from "@avazal/schema/agents/agent-apps";
import { Schema } from "effect";
import { request, requestJson } from "@/lib/network/api";

export const fetchAgentApps = (signal?: AbortSignal) =>
  requestJson(Schema.Array(AgentApp), AGENT_APPS_PATH, { signal });

export const disconnectAgentApp = async (appId: AgentAppId) => {
  await request(`${AGENT_APPS_PATH}/${encodeURIComponent(appId)}`, {
    method: "DELETE",
  });
};

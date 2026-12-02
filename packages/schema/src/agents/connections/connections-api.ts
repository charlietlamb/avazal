import type { AgentConnectionId } from "../runs/ids";

export const CONNECTIONS_PATH = "/v1/agents/connections";
export const AGENT_CHOICES_PATH = "/v1/agents/choices";
export const OAUTH_PATH = `${CONNECTIONS_PATH}/oauth`;
export const OAUTH_CALLBACK_PATH = `${OAUTH_PATH}/callback`;

export const captainsPath = (connectionId: AgentConnectionId) =>
  `${CONNECTIONS_PATH}/${encodeURIComponent(connectionId)}/captains`;

import {
  DEFAULT_KEY_DAYS,
  MAX_KEY_DAYS,
} from "@avazal/schema/agents/agent-keys";
import { API_KEY_PREFIX } from "@avazal/schema/public/endpoints";
import type { ApiKeyConfigurationOptions } from "@better-auth/api-key";

export const DAY_SECONDS = 86_400;

/* Keys are minted and revoked only through AgentCredentials, which pins the organization and scopes; the plugin's own HTTP routes stay closed. */
export const AGENT_KEY_PATHS = [
  "/api-key/create",
  "/api-key/get",
  "/api-key/update",
  "/api-key/delete",
  "/api-key/list",
] as const;

export const agentKeyOptions = {
  defaultPrefix: API_KEY_PREFIX,
  enableMetadata: true,
  requireName: true,
  maximumNameLength: 64,
  keyExpiration: {
    defaultExpiresIn: DEFAULT_KEY_DAYS * DAY_SECONDS,
    maxExpiresIn: MAX_KEY_DAYS,
  },
  rateLimit: { enabled: true, timeWindow: 60_000, maxRequests: 600 },
} satisfies ApiKeyConfigurationOptions;

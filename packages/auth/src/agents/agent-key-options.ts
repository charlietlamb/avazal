import type { ApiKeyConfigurationOptions } from "@better-auth/api-key";

const AGENT_KEY_PREFIX = "avz_";

/* Keys are minted and revoked only through AgentCredentials, which pins the organization and scopes; the plugin's own HTTP routes stay closed. */
export const AGENT_KEY_PATHS = [
  "/api-key/create",
  "/api-key/get",
  "/api-key/update",
  "/api-key/delete",
  "/api-key/list",
] as const;

export const agentKeyOptions = {
  defaultPrefix: AGENT_KEY_PREFIX,
  enableMetadata: true,
  requireName: true,
  maximumNameLength: 64,
  keyExpiration: { defaultExpiresIn: null, maxExpiresIn: 365 },
  rateLimit: { enabled: true, timeWindow: 60_000, maxRequests: 600 },
} satisfies ApiKeyConfigurationOptions;

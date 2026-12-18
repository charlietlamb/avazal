import { AGENT_SCOPES } from "../agents/agent-scopes";
import { API_KEY_PREFIX, MCP_PATH } from "./endpoints";

export const AUTH_BASE_PATH = "/api/auth";
export const OAUTH_PAGE_PATH = "/oauth";
export const OFFLINE_ACCESS = "offline_access";
export const OAUTH_SCOPES = [...AGENT_SCOPES, OFFLINE_ACCESS];

export const OAUTH_ACCESS_TOKEN_PREFIX = `${API_KEY_PREFIX}at_`;
export const OAUTH_REFRESH_TOKEN_PREFIX = `${API_KEY_PREFIX}rt_`;
export const OAUTH_CLIENT_ID_PREFIX = `${API_KEY_PREFIX}ci_`;

export const PROTECTED_RESOURCE_PATH = "/.well-known/oauth-protected-resource";
const MCP_RESOURCE_METADATA_PATH = `${PROTECTED_RESOURCE_PATH}${MCP_PATH}`;

export const AUTH_SERVER_METADATA_PATH =
  "/.well-known/oauth-authorization-server";
export const DISCOVERY_PATHS = [
  PROTECTED_RESOURCE_PATH,
  MCP_RESOURCE_METADATA_PATH,
  AUTH_SERVER_METADATA_PATH,
  `${AUTH_SERVER_METADATA_PATH}${AUTH_BASE_PATH}`,
];

export const mcpResource = (origin: string) => `${origin}${MCP_PATH}`;

export const resourceMetadataUrl = (resource: string) =>
  new URL(MCP_RESOURCE_METADATA_PATH, resource).href;

export const isOAuthAccessToken = (secret: string) =>
  secret.startsWith(OAUTH_ACCESS_TOKEN_PREFIX);

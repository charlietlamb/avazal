import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";

export const MCP_REDIRECT = "http://127.0.0.1:33419/callback";
export const MCP_CLIENT_NAME = "E2E MCP client";

export const mcpOAuthClient = (mcpUrl: string) => {
  let information: OAuthClientInformationMixed | undefined;
  let saved: OAuthTokens | undefined;
  let verifier = "";
  let authorizeUrl: URL | undefined;
  const provider: OAuthClientProvider = {
    redirectUrl: MCP_REDIRECT,
    clientMetadata: {
      client_name: MCP_CLIENT_NAME,
      redirect_uris: [MCP_REDIRECT],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    clientInformation: () => information,
    saveClientInformation: (next) => {
      information = next;
    },
    tokens: () => saved,
    saveTokens: (next) => {
      saved = next;
    },
    redirectToAuthorization: (url) => {
      authorizeUrl = url;
    },
    saveCodeVerifier: (next) => {
      verifier = next;
    },
    codeVerifier: () => verifier,
  };
  const transport = () =>
    new StreamableHTTPClientTransport(new URL(mcpUrl), {
      authProvider: provider,
    });
  const connect = async () => {
    const client = new Client({ name: "e2e-mcp-oauth", version: "1.0.0" });
    await client.connect(transport());
    return client;
  };
  return {
    tokens: () => saved,
    connect,
    start: async () => {
      const refused = await connect().catch((error: unknown) => error);
      if (!(refused instanceof UnauthorizedError && authorizeUrl)) {
        throw new Error(`Expected an OAuth redirect, got ${String(refused)}`);
      }
      return authorizeUrl;
    },
    finish: async (code: string) => {
      await transport().finishAuth(code);
      return connect();
    },
  };
};

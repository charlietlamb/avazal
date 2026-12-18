import { Auth, type AuthInstance } from "@avazal/auth";
import { AuthConfig, type AuthConfigShape } from "@avazal/auth/config";
import { mcpResourceFor } from "@avazal/auth/oauth/mcp-audiences";
import { MCP_GUIDE_PATH } from "@avazal/schema/public/docs";
import {
  OAUTH_SCOPES,
  PROTECTED_RESOURCE_PATH,
} from "@avazal/schema/public/oauth";
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { Effect } from "effect";
import { publicOrigin } from "../../http/public-origin";

const protectedResource = async (
  request: Request,
  auth: AuthInstance,
  config: AuthConfigShape
) =>
  Response.json(
    await oauthProviderResourceClient(auth)
      .getActions()
      .getProtectedResourceMetadata({
        resource: mcpResourceFor(config, publicOrigin(request)),
        authorization_servers: [(await auth.$context).baseURL],
        scopes_supported: OAUTH_SCOPES,
        bearer_methods_supported: ["header"],
        resource_name: "Avazal",
        resource_documentation: `${config.origins.docs}${MCP_GUIDE_PATH}`,
      })
  );

export type Discovery = (request: Request) => Promise<Response>;

export const makeDiscovery = Effect.gen(function* () {
  const auth = yield* Auth;
  const config = yield* AuthConfig;
  const metadata = oauthProviderAuthServerMetadata(auth);
  return (request: Request) =>
    new URL(request.url).pathname.startsWith(PROTECTED_RESOURCE_PATH)
      ? protectedResource(request, auth, config)
      : metadata(request);
});

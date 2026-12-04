import type { AuthInstance } from "@avazal/auth";
import {
  mcpResource,
  OAUTH_SCOPES,
  PROTECTED_RESOURCE_PATH,
} from "@avazal/schema/public/oauth";
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";

const protectedResource = async (
  auth: AuthInstance,
  origin: string,
  docs: string
) =>
  Response.json(
    await oauthProviderResourceClient(auth)
      .getActions()
      .getProtectedResourceMetadata({
        resource: mcpResource(origin),
        authorization_servers: [(await auth.$context).baseURL],
        scopes_supported: OAUTH_SCOPES,
        bearer_methods_supported: ["header"],
        resource_name: "Avazal",
        resource_documentation: `${docs}/connect`,
      })
  );

export const discovery = (
  request: Request,
  auth: AuthInstance,
  origin: string,
  docs: string
) =>
  new URL(request.url).pathname.startsWith(PROTECTED_RESOURCE_PATH)
    ? protectedResource(auth, origin, docs)
    : oauthProviderAuthServerMetadata(auth)(request);

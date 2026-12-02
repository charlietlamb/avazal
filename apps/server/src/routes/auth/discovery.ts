import type { AuthInstance } from "@avazal/auth";
import { DOCS_URL } from "@avazal/schema/public/docs";
import {
  mcpResource,
  OAUTH_SCOPES,
  PROTECTED_RESOURCE_PATH,
} from "@avazal/schema/public/oauth";
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { publicOrigin } from "../../http/public-origin";

const protectedResource = async (request: Request, auth: AuthInstance) =>
  Response.json(
    await oauthProviderResourceClient(auth)
      .getActions()
      .getProtectedResourceMetadata({
        resource: mcpResource(publicOrigin(request)),
        authorization_servers: [(await auth.$context).baseURL],
        scopes_supported: OAUTH_SCOPES,
        bearer_methods_supported: ["header"],
        resource_name: "Avazal",
        resource_documentation: `${DOCS_URL}/connect`,
      })
  );

export const discovery = (request: Request, auth: AuthInstance) =>
  new URL(request.url).pathname.startsWith(PROTECTED_RESOURCE_PATH)
    ? protectedResource(request, auth)
    : oauthProviderAuthServerMetadata(auth)(request);

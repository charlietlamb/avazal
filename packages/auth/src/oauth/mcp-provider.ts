import type { OAuthIssuer } from "@avazal/accounts/oauth/oauth-issuer";
import { requiredResource } from "@avazal/accounts/oauth/oauth-issuer";
import {
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_CLIENT_ID_PREFIX,
  OAUTH_PAGE_PATH,
  OAUTH_REFRESH_TOKEN_PREFIX,
  OAUTH_SCOPES,
} from "@avazal/schema/public/oauth";
import { getCurrentAuthContext } from "@better-auth/core/context";
import { generateRandomString } from "better-auth/crypto";
import type { AuthConfigShape } from "../config";
import { tagAudience } from "./audience-tag";
import { mcpAudiences } from "./mcp-audiences";

const audienceTaggedToken = async () => {
  const { body } = await getCurrentAuthContext();
  return tagAudience(
    generateRandomString(32, "A-Z", "a-z"),
    requiredResource(body)
  );
};

export const mcpIssuer = (
  config: Pick<AuthConfigShape, "origins" | "url">
): OAuthIssuer => ({
  audiences: mcpAudiences(config),
  generateOpaqueAccessToken: audienceTaggedToken,
  clients: { legacy: true, prefix: OAUTH_CLIENT_ID_PREFIX },
  page: `${config.url}${OAUTH_PAGE_PATH}`,
  prefix: {
    access: OAUTH_ACCESS_TOKEN_PREFIX,
    refresh: OAUTH_REFRESH_TOKEN_PREFIX,
  },
  scopes: OAUTH_SCOPES,
});

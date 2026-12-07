import {
  LINK_START_PATH,
  LINK_TICKET_PATH,
} from "@avazal/schema/desktop/bridge";
import { CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import {
  type Capability,
  scopesFor,
} from "@avazal/schema/providers/capability";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { Schema } from "effect";
import { authClient, currentPath } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { desktop } from "@/lib/desktop/desktop";
import { jsonBody, requestJson } from "@/lib/network/api";
import { announceLinkStarted } from "@/lib/network/refresh-on-return";

export const GMAIL_PROVIDER_ID = "gmail";
export const GOOGLE_CAPABILITIES = scopesFor(["mail", "calendar"]);

interface ProviderLink {
  readonly callbackPath: string;
  readonly errorPath: string;
  readonly scopes?: readonly string[];
}

const linkProvider = (providerId: string, link: ProviderLink) =>
  desktop
    ? desktop.invoke("link", { providerId, ...link }).then(announceLinkStarted)
    : unwrap(
        authClient.oauth2.link({
          providerId,
          ...(link.scopes ? { scopes: [...link.scopes] } : {}),
          callbackURL: link.callbackPath,
          errorCallbackURL: link.errorPath,
        })
      );

const LinkTicket = Schema.Struct({ ticket: Schema.String });

const startLinkHop = async (providerId: string, link: ProviderLink) => {
  const { ticket } = await requestJson(
    LinkTicket,
    LINK_TICKET_PATH,
    jsonBody("POST", {
      providerId,
      ...(link.scopes ? { scopes: [...link.scopes] } : {}),
      callbackPath: link.callbackPath,
      errorPath: link.errorPath,
      returnTo: "web",
    })
  );
  window.location.assign(
    `${LINK_START_PATH}?ticket=${encodeURIComponent(ticket)}`
  );
};

export const linkAcrossOrigins = (providerId: string, link: ProviderLink) =>
  desktop ? linkProvider(providerId, link) : startLinkHop(providerId, link);

export const linkGithubAccount = (callbackPath: string) =>
  linkAcrossOrigins("github-connect", {
    callbackPath,
    errorPath: WORKSPACE_PATHS.organization,
  });

export const connectGmail = (
  callbackPath = currentPath(),
  errorPath: string = CONNECT_RESULT_PATH
) =>
  linkProvider(GMAIL_PROVIDER_ID, {
    scopes: GOOGLE_CAPABILITIES,
    callbackPath,
    errorPath,
  });

export const linkCapability = (capability: Capability) =>
  linkProvider(GMAIL_PROVIDER_ID, {
    scopes: scopesFor(["mail", capability]),
    callbackPath: CONNECT_RESULT_PATH,
    errorPath: `${CONNECT_RESULT_PATH}?capability=${capability}`,
  });

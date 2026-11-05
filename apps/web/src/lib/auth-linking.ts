import { type Capability, scopesFor } from "@avazal/schema/deliverability";
import {
  LINK_START_PATH,
  LINK_TICKET_PATH,
} from "@avazal/schema/desktop-bridge";
import {
  CONNECT_RESULT_PATH,
  permissionResultPath,
} from "@avazal/schema/errors";
import { Schema } from "effect";
import { authClient, currentPath } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-result";
import { desktop } from "@/lib/desktop";
import { announceLinkStarted } from "@/lib/refresh-on-return";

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
const decodeLinkTicket = Schema.decodeUnknownPromise(LinkTicket);

const startLinkHop = async (providerId: string, link: ProviderLink) => {
  const response = await fetch(LINK_TICKET_PATH, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      providerId,
      ...(link.scopes ? { scopes: [...link.scopes] } : {}),
      callbackPath: link.callbackPath,
      errorPath: link.errorPath,
      returnTo: "web",
    }),
  });
  if (!response.ok) {
    throw new Error("Could not start linking.");
  }
  const { ticket } = await decodeLinkTicket(await response.json());
  window.location.assign(
    `${LINK_START_PATH}?ticket=${encodeURIComponent(ticket)}`
  );
};

export const linkAcrossOrigins = (providerId: string, link: ProviderLink) =>
  desktop ? linkProvider(providerId, link) : startLinkHop(providerId, link);

export const connectGmail = () =>
  linkProvider(GMAIL_PROVIDER_ID, {
    scopes: GOOGLE_CAPABILITIES,
    callbackPath: currentPath(),
    errorPath: CONNECT_RESULT_PATH,
  });

export const linkCapability = (capability: Capability) => {
  const resultPath = permissionResultPath(capability);
  return linkProvider(GMAIL_PROVIDER_ID, {
    scopes: scopesFor(["mail", capability]),
    callbackPath: resultPath,
    errorPath: `${resultPath}?capability=${capability}`,
  });
};

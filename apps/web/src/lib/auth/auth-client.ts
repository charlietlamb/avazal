import { ac, roles } from "@avazal/schema/access/org-permissions";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import {
  genericOAuthClient,
  multiSessionClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { desktop } from "@/lib/desktop/desktop";

const DESKTOP_AUTH_BASE = "http://avazal.invalid";

const throughAppProtocol = (
  input: string | URL | Request,
  init?: RequestInit
) => {
  const url = new URL(input instanceof Request ? input.url : input);
  return fetch(`${url.pathname}${url.search}`, init);
};

export const authClient = createAuthClient({
  plugins: [
    organizationClient({ ac, roles }),
    genericOAuthClient(),
    multiSessionClient(),
    oauthProviderClient(),
  ],
  ...(desktop
    ? {
        baseURL: DESKTOP_AUTH_BASE,
        fetchOptions: { customFetchImpl: throughAppProtocol },
      }
    : {}),
});

export const currentPath = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;

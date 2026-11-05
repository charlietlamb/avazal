import { ac, roles } from "@avazal/schema/access/org-permissions";
import { type Capability, scopesFor } from "@avazal/schema/deliverability";
import {
  LINK_START_PATH,
  LINK_TICKET_PATH,
} from "@avazal/schema/desktop-bridge";
import {
  CONNECT_RESULT_PATH,
  permissionResultPath,
  SIGN_IN_RESULT_PATH,
} from "@avazal/schema/errors";
import {
  genericOAuthClient,
  multiSessionClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { Schema } from "effect";
import { wipeDeviceCache } from "@/data/device-cache/persist";
import { forgetUser } from "@/data/device-cache/remembered-user";
import { desktop } from "@/lib/desktop";
import { hasOtherAccount } from "@/lib/device-accounts";
import { announceLinkStarted } from "@/lib/refresh-on-return";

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
  ],
  ...(desktop
    ? {
        baseURL: DESKTOP_AUTH_BASE,
        fetchOptions: { customFetchImpl: throughAppProtocol },
      }
    : {}),
});

const { signIn } = authClient;

const currentPath = () =>
  `${window.location.pathname}${window.location.search}`;

export const signInWithGoogle = (callbackURL = currentPath()) =>
  desktop
    ? desktop.invoke("signIn", "signIn")
    : unwrap(
        signIn.social({
          provider: "google",
          callbackURL,
          errorCallbackURL: SIGN_IN_RESULT_PATH,
        })
      );

export const addAccount = () =>
  desktop ? desktop.invoke("signIn", "addAccount") : signInWithGoogle("/");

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

export const listDeviceSessions = () =>
  unwrap(authClient.multiSession.listDeviceSessions());

const forgetDevice = () => {
  forgetUser();
  return wipeDeviceCache();
};

export const switchAccount = async (sessionToken: string) => {
  await unwrap(authClient.multiSession.setActive({ sessionToken }));
  forgetUser();
  window.location.assign("/");
};

export const switchWorkspace = async (organizationId: string) => {
  await unwrap(authClient.organization.setActive({ organizationId }));
  window.location.assign("/");
};

export const signOut = async (returnTo = "/") => {
  const [current, listed] = await Promise.all([
    unwrap(authClient.getSession()),
    listDeviceSessions().catch(() => []),
  ]);
  await (current && hasOtherAccount(listed, current.user.id)
    ? unwrap(
        authClient.multiSession.revoke({ sessionToken: current.session.token })
      )
    : unwrap(authClient.signOut()));
  await forgetDevice();
  window.location.assign(returnTo);
};

export const signOutAll = async () => {
  await unwrap(authClient.signOut());
  await forgetDevice();
  window.location.assign("/");
};

export const useSessionUser = () => authClient.useSession().data?.user ?? null;

export class AuthRequestError extends Error {
  readonly code: string | null;
  readonly status: number;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface AuthResult<Data> {
  readonly data: Data | null;
  readonly error: {
    readonly code?: string | undefined;
    readonly message?: string | undefined;
    readonly status: number;
  } | null;
}

export const unwrap = async <Data>(
  call: Promise<AuthResult<Data>>
): Promise<Data> => {
  const { data, error } = await call;
  if (error) {
    throw new AuthRequestError(
      error.message ?? "Something went wrong.",
      error.status,
      error.code ?? null
    );
  }
  return data as Data;
};

import { ac, roles } from "@avazal/schema/access/org-permissions";
import { type Capability, scopesFor } from "@avazal/schema/deliverability";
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

const GMAIL_PROVIDER_ID = "gmail";

interface ProviderLink {
  readonly callbackPath: string;
  readonly errorPath: string;
  readonly scopes?: readonly string[];
}

export const linkProvider = (providerId: string, link: ProviderLink) =>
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

export const connectGmail = () =>
  linkProvider(GMAIL_PROVIDER_ID, {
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

// Account changes reload the page so no query, loader or event stream from the
// previous account survives.
export const switchAccount = async (sessionToken: string) => {
  await unwrap(authClient.multiSession.setActive({ sessionToken }));
  window.location.assign("/");
};

export const signOut = async (returnTo = "/") => {
  const [current, listed] = await Promise.all([
    unwrap(authClient.getSession()),
    // A server without multi-session answers 404; sign out normally then.
    listDeviceSessions().catch(() => []),
  ]);
  await (current && hasOtherAccount(listed, current.user.id)
    ? unwrap(
        authClient.multiSession.revoke({ sessionToken: current.session.token })
      )
    : unwrap(authClient.signOut()));
  window.location.assign(returnTo);
};

export const signOutAll = async () => {
  await unwrap(authClient.signOut());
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

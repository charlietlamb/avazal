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
import { hasOtherAccount } from "@/lib/device-accounts";

export const authClient = createAuthClient({
  plugins: [organizationClient(), genericOAuthClient(), multiSessionClient()],
});

const { signIn } = authClient;

const currentPath = () =>
  `${window.location.pathname}${window.location.search}`;

export const signInWithGoogle = (callbackURL = currentPath()) =>
  unwrap(
    signIn.social({
      provider: "google",
      callbackURL,
      errorCallbackURL: SIGN_IN_RESULT_PATH,
    })
  );

export const connectGmail = () =>
  unwrap(
    authClient.oauth2.link({
      providerId: "gmail",
      callbackURL: currentPath(),
      errorCallbackURL: CONNECT_RESULT_PATH,
    })
  );

export const linkCapability = (capability: Capability) => {
  const resultPath = permissionResultPath(capability);
  return unwrap(
    authClient.oauth2.link({
      providerId: "gmail",
      scopes: [...scopesFor(["mail", capability])],
      callbackURL: resultPath,
      errorCallbackURL: `${resultPath}?capability=${capability}`,
    })
  );
};

export const listDeviceSessions = () =>
  unwrap(authClient.multiSession.listDeviceSessions());

// Account changes reload the page so no query, loader or event stream from the
// previous account survives.
export const switchAccount = async (sessionToken: string) => {
  await unwrap(authClient.multiSession.setActive({ sessionToken }));
  window.location.assign("/inbox");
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

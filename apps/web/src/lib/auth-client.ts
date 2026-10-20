import { type Capability, scopesFor } from "@avazal/schema/deliverability";
import {
  CONNECT_RESULT_PATH,
  PERMISSIONS_RESULT_PATH,
  SIGN_IN_RESULT_PATH,
} from "@avazal/schema/errors";
import {
  genericOAuthClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  plugins: [organizationClient(), genericOAuthClient()],
});

const { signIn } = authClient;

const currentPath = () =>
  `${window.location.pathname}${window.location.search}`;

export const signInWithGoogle = () =>
  unwrap(
    signIn.social({
      provider: "google",
      callbackURL: currentPath(),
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

export const linkCapability = (capability: Capability) =>
  unwrap(
    authClient.oauth2.link({
      providerId: "gmail",
      scopes: [...scopesFor(["mail", capability])],
      callbackURL: PERMISSIONS_RESULT_PATH,
      errorCallbackURL: PERMISSIONS_RESULT_PATH,
    })
  );

export const signOut = async (returnTo = "/") => {
  await unwrap(authClient.signOut());
  window.location.assign(returnTo);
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

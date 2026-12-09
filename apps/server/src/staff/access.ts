import type { AuthInstance } from "@avazal/auth";
import { SIGN_IN_RESULT_PATH } from "@avazal/schema/errors";
import { APP_SIGN_IN } from "./config";

const whitespace = /\s/;

export const staffAuth = (api: AuthInstance["api"]) => ({
  user: async (headers: Headers) =>
    (
      await api.getSession({
        headers,
        query: { disableCookieCache: true, disableRefresh: true },
      })
    )?.user,
  start: (headers: Headers) =>
    api.signInSocial({
      asResponse: true,
      headers,
      body: {
        provider: "google",
        callbackURL: APP_SIGN_IN,
        errorCallbackURL: SIGN_IN_RESULT_PATH,
      },
    }),
  issue: (headers: Headers) => api.generateOneTimeToken({ headers }),
  accept: (token: string) =>
    api.verifyOneTimeToken({ asResponse: true, body: { token } }),
  signOut: (headers: Headers) =>
    api.signOut({
      asResponse: true,
      headers: new Headers({ cookie: headers.get("cookie") ?? "" }),
    }),
});

export type StaffAuth = Omit<ReturnType<typeof staffAuth>, "user"> & {
  readonly user: (
    headers: Headers
  ) => Promise<
    { readonly email: string; readonly emailVerified: boolean } | undefined
  >;
};

export const staffAccess = async (auth: StaffAuth, headers: Headers) => {
  const user = await auth.user(headers);
  if (!user) {
    return "signed-out";
  }
  const { email, emailVerified } = user;
  const at = email.lastIndexOf("@");
  return emailVerified === true &&
    at > 0 &&
    email.indexOf("@") === at &&
    !whitespace.test(email) &&
    email.slice(at + 1).toLowerCase() === "avazal.com"
    ? "allowed"
    : "forbidden";
};

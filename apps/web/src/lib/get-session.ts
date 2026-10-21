import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { serverUrl } from "@/lib/server/server-url";
import { rememberBrowserTimeZone } from "@/settings/scheduling-api";

type SessionState = "signedIn" | "signedOut" | "unreachable";

const hasUser = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "user" in value &&
  Boolean(value.user);

const state = (session: SessionState) => ({ session });

const SIGNED_IN = state("signedIn");
let signedInHere = false;

export const currentSession = () =>
  signedInHere
    ? SIGNED_IN
    : getSession().then((result) => {
        signedInHere =
          typeof window !== "undefined" && result.session === "signedIn";
        if (signedInHere) {
          rememberBrowserTimeZone();
        }
        return result;
      });

const getSession = createServerFn({ method: "GET" }).handler(async () => {
  const baseUrl = serverUrl();
  if (!baseUrl) {
    return state("signedOut");
  }
  const response = await fetch(`${baseUrl}/api/auth/get-session`, {
    headers: { cookie: getRequest().headers.get("cookie") ?? "" },
  }).catch(() => null);
  if (response === null) {
    return state("unreachable");
  }
  if (!response.ok) {
    return state("signedOut");
  }
  return state(hasUser(await response.json()) ? "signedIn" : "signedOut");
});

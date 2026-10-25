import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { desktop } from "@/lib/desktop";
import { serverUrl } from "@/lib/server/server-url";

type SessionState = "signedIn" | "signedOut" | "unreachable";

const SESSION_PATH = "/api/auth/get-session";

const hasUser = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "user" in value &&
  Boolean(value.user);

const state = (session: SessionState) => ({ session });

const SIGNED_IN = state("signedIn");
let signedInHere = false;

const sessionOf = async (response: Response | null) => {
  if (response === null || response.status === 502) {
    return state("unreachable");
  }
  if (!response.ok) {
    return state("signedOut");
  }
  return state(hasUser(await response.json()) ? "signedIn" : "signedOut");
};

const getSession = createServerFn({ method: "GET" }).handler(() => {
  const baseUrl = serverUrl();
  if (!baseUrl) {
    return state("signedOut");
  }
  return fetch(`${baseUrl}${SESSION_PATH}`, {
    headers: { cookie: getRequest().headers.get("cookie") ?? "" },
  })
    .catch(() => null)
    .then(sessionOf);
});

const getDesktopSession = () =>
  fetch(SESSION_PATH)
    .catch(() => null)
    .then(sessionOf);

export const currentSession = () =>
  signedInHere
    ? SIGNED_IN
    : (desktop ? getDesktopSession() : getSession()).then((result) => {
        signedInHere =
          typeof window !== "undefined" && result.session === "signedIn";
        return result;
      });

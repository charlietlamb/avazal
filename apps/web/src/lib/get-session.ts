import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { desktop } from "@/lib/desktop";
import { serverUrl } from "@/lib/server/server-url";

type SessionState = "signedIn" | "signedOut" | "unreachable" | "waitlisted";

const SESSION_PATH = "/api/auth/get-session";
const ACCESS_PATH = "/v1/access";

const hasUser = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "user" in value &&
  Boolean(value.user);

const state = (session: SessionState) => ({ session });

const SIGNED_IN = state("signedIn");
let signedInHere = false;

const isAccessPending = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "_tag" in value &&
  value._tag === "AccessPending";

const accessOf = async (response: Response | null) =>
  response?.status === 403 &&
  isAccessPending(await response.json().catch(() => null))
    ? state("waitlisted")
    : SIGNED_IN;

const sessionOf = async (
  response: Response | null,
  checkAccess: () => Promise<Response | null>
) => {
  if (response === null || response.status === 502) {
    return state("unreachable");
  }
  if (!response.ok) {
    return state("signedOut");
  }
  if (!hasUser(await response.json())) {
    return state("signedOut");
  }
  return accessOf(await checkAccess());
};

const getSession = createServerFn({ method: "GET" }).handler(() => {
  const baseUrl = serverUrl();
  if (!baseUrl) {
    return state("signedOut");
  }
  const headers = { cookie: getRequest().headers.get("cookie") ?? "" };
  return fetch(`${baseUrl}${SESSION_PATH}`, { headers })
    .catch(() => null)
    .then((response) =>
      sessionOf(response, () =>
        fetch(`${baseUrl}${ACCESS_PATH}`, { headers }).catch(() => null)
      )
    );
});

const getDesktopSession = () =>
  fetch(SESSION_PATH)
    .catch(() => null)
    .then((response) =>
      sessionOf(response, () => fetch(ACCESS_PATH).catch(() => null))
    );

export const currentSession = () =>
  signedInHere
    ? SIGNED_IN
    : (desktop ? getDesktopSession() : getSession()).then((result) => {
        signedInHere =
          typeof window !== "undefined" && result.session === "signedIn";
        return result;
      });

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { openDeviceCache } from "@/data/device-cache/open-device-cache";
import { wipeDeviceCache } from "@/data/device-cache/persist";
import {
  forgetUser,
  rememberedUser,
  rememberUser,
} from "@/data/device-cache/remembered-user";
import { desktop } from "@/lib/desktop";
import { queryClient } from "@/lib/query-client";
import { serverUrl } from "@/lib/server/server-url";

type SessionState = "signedIn" | "signedOut" | "unreachable" | "waitlisted";

interface SessionResult {
  readonly session: SessionState;
  readonly userId?: string;
}

const SESSION_PATH = "/api/auth/get-session";
const ACCESS_PATH = "/v1/access";

const userIdOf = (value: unknown) => {
  const user =
    typeof value === "object" && value !== null && "user" in value
      ? value.user
      : null;
  return typeof user === "object" &&
    user !== null &&
    "id" in user &&
    typeof user.id === "string"
    ? user.id
    : null;
};

const state = (session: SessionState): SessionResult => ({ session });

const SIGNED_IN = state("signedIn");
let signedInHere = false;

const isAccessPending = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "_tag" in value &&
  value._tag === "AccessPending";

const accessOf = async (response: Response | null, userId: string) =>
  response?.status === 403 &&
  isAccessPending(await response.json().catch(() => null))
    ? state("waitlisted")
    : { session: "signedIn" as const, userId };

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
  const userId = userIdOf(await response.json());
  if (userId === null) {
    return state("signedOut");
  }
  return accessOf(await checkAccess(), userId);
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

const fetchSession = (): Promise<SessionResult> =>
  desktop ? getDesktopSession() : getSession();

const confirmRemembered = (userId: string) =>
  fetchSession().then((result) => {
    if (result.session === "unreachable" || result.userId === userId) {
      return;
    }
    forgetUser();
    wipeDeviceCache().finally(() => window.location.reload());
  });

const resumeRemembered = async (userId: string) => {
  signedInHere = true;
  confirmRemembered(userId).catch(() => undefined);
  await openDeviceCache(queryClient, userId);
  return SIGNED_IN;
};

const startSession = async () => {
  const result = await fetchSession();
  signedInHere = typeof window !== "undefined" && result.session === "signedIn";
  if (signedInHere && result.userId !== undefined) {
    rememberUser(result.userId);
    await openDeviceCache(queryClient, result.userId);
  }
  return state(result.session);
};

export const currentSession = () => {
  if (signedInHere) {
    return SIGNED_IN;
  }
  const remembered = typeof window === "undefined" ? null : rememberedUser();
  return remembered === null ? startSession() : resumeRemembered(remembered);
};

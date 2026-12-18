import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import {
  openDeviceCache,
  wipeDeviceCache,
} from "@/data/device-cache/open-device-cache";
import {
  forgetUser,
  rememberedUser,
  rememberUser,
} from "@/data/device-cache/remembered-user";
import { type SessionResult, sessionOf, state } from "@/lib/auth/session-state";
import { desktop } from "@/lib/desktop/desktop";
import { serverUrl } from "@/lib/server/server-url";
import { queryClient } from "@/query-client";

const SESSION_PATH = "/api/auth/get-session";
const WORKSPACE_PATH = "/v1/access";

const checkBrowserWorkspace = () =>
  fetch(WORKSPACE_PATH, { cache: "no-store" }).catch(() => null);

const RETRY_DELAYS_MS = [250, 750, 1500];

const SIGNED_IN = state("signedIn");
let signedInHere = false;
let starting: Promise<SessionResult> | null = null;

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
        fetch(`${baseUrl}${WORKSPACE_PATH}`, { headers }).catch(() => null)
      )
    );
});

const getDesktopSession = () =>
  fetch(SESSION_PATH)
    .catch(() => null)
    .then((response) => sessionOf(response, checkBrowserWorkspace));

const fetchSessionOnce = (): Promise<SessionResult> =>
  desktop ? getDesktopSession() : getSession();

const fetchSession = async (): Promise<SessionResult> => {
  let result = await fetchSessionOnce();
  for (const delay of RETRY_DELAYS_MS) {
    if (result.session !== "unreachable") {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    result = await fetchSessionOnce();
  }
  return result;
};

const confirmRemembered = (userId: string) =>
  fetchSession().then((result) => {
    if (
      result.session === "unreachable" ||
      (result.session === "signedIn" && result.userId === userId)
    ) {
      return;
    }
    forgetUser();
    wipeDeviceCache().finally(() => window.location.reload());
  });

const resumeRemembered = async (userId: string) => {
  if (!signedInHere) {
    signedInHere = true;
    confirmRemembered(userId).catch(() => undefined);
  }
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

const startOnce = () => {
  starting ??= startSession().finally(() => {
    starting = null;
  });
  return starting;
};

export const currentSession = () => {
  const remembered = typeof window === "undefined" ? null : rememberedUser();
  if (remembered !== null) {
    return resumeRemembered(remembered);
  }
  return signedInHere ? SIGNED_IN : startOnce();
};

export const warmSession = () => {
  if (typeof window !== "undefined") {
    Promise.resolve(currentSession()).catch(() => undefined);
  }
};

export const deviceCacheReady = async () => {
  if (typeof window !== "undefined" && rememberedUser() !== null) {
    await currentSession();
  }
};

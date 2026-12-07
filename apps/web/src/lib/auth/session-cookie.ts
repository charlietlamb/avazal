import { getRouteApi } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookies } from "@tanstack/react-start/server";

const SESSION_COOKIE = "avazal.session_token";

export const hasSessionCookie = createIsomorphicFn()
  .server(() =>
    Object.keys(getCookies()).some((name) => name.includes(SESSION_COOKIE))
  )
  .client(() => true);

const root = getRouteApi("__root__");

export const useSessionCookie = () =>
  root.useLoaderData({ select: (data) => data.sessionCookie });

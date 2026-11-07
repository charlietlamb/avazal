import { DESKTOP_SCHEME } from "@avazal/schema/desktop/bridge";
import type { CookieJar } from "./cookie-jar";

type SessionJar = Pick<CookieJar, "header" | "merge">;

const ELECTRON_ORIGIN = `${DESKTOP_SCHEME}:/`;

export const apiHeaders = (jar: SessionJar): Record<string, string> => {
  const cookie = jar.header();
  return cookie
    ? { cookie, "electron-origin": ELECTRON_ORIGIN }
    : { "electron-origin": ELECTRON_ORIGIN };
};

export const absorbCookies = (jar: SessionJar, response: Response) =>
  jar.merge(response.headers.getSetCookie());

const SESSION_TOKEN = /(?:^|;\s*)((?:__Secure-)?[\w.-]*session_token=[^;]*)/;

/* The session token stays put while better-auth's cookie cache rotates, so media cached on disk survives a cache refresh. */
export const sessionIdentity = (cookieHeader: string) =>
  SESSION_TOKEN.exec(cookieHeader)?.[1] ?? cookieHeader;

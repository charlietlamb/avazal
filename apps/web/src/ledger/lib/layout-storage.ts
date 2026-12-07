import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

const YEAR_SECONDS = 60 * 60 * 24 * 365;

const readCookie = createIsomorphicFn()
  .server((key: string) => getCookie(encodeURIComponent(key)) ?? null)
  .client((key: string) => {
    const prefix = `${encodeURIComponent(key)}=`;
    const value = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(prefix))
      ?.slice(prefix.length);
    return value === undefined ? null : decodeURIComponent(value);
  });

const cookieStorage = {
  getItem: readCookie,
  setItem: (key: string, value: string) => {
    // biome-ignore lint/suspicious/noDocumentCookie: the server reads this layout to render the shell at its saved size
    document.cookie = `${encodeURIComponent(key)}=${encodeURIComponent(value)}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
  },
};

export const layoutStorage =
  typeof window === "undefined" || window.location.protocol.startsWith("http")
    ? cookieStorage
    : localStorage;

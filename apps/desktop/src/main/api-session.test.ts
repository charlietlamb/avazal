import { describe, expect, test } from "bun:test";
import { DESKTOP_SCHEME } from "@avazal/schema/desktop-bridge";
import { absorbCookies, apiHeaders } from "./api-session";
import { applySetCookies, cookieHeader } from "./cookie-jar";

const jarOf = (setCookies: readonly string[]) => {
  let cookies = applySetCookies({}, setCookies);
  return {
    header: () => cookieHeader(cookies),
    merge: (next: readonly string[]) => {
      cookies = applySetCookies(cookies, next);
    },
  };
};

describe("api session", () => {
  test("sends the session cookie and the desktop origin", () => {
    expect(apiHeaders(jarOf(["avazal.session_token=a"]))).toEqual({
      cookie: "avazal.session_token=a",
      "electron-origin": `${DESKTOP_SCHEME}:/`,
    });
  });

  test("leaves the cookie out when the jar is empty", () => {
    expect(apiHeaders(jarOf([]))).toEqual({
      "electron-origin": `${DESKTOP_SCHEME}:/`,
    });
  });

  test("keeps the cookies a response sets", () => {
    const jar = jarOf([]);
    absorbCookies(
      jar,
      new Response(null, { headers: { "set-cookie": "a=1; Path=/" } })
    );
    expect(jar.header()).toBe("a=1");
  });
});

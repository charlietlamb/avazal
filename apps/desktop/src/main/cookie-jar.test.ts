import { describe, expect, test } from "bun:test";
import { applySetCookies, cookieHeader } from "./cookie-jar";

const NOW = Date.parse("2026-10-24T12:00:00Z");

describe("cookie jar", () => {
  test("stores new cookies and sends them back", () => {
    const cookies = applySetCookies(
      {},
      [
        "avazal.session_token=abc.sig; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax",
        "avazal.session_data=xyz; Path=/",
      ],
      NOW
    );
    expect(cookieHeader(cookies, NOW)).toBe(
      "avazal.session_token=abc.sig; avazal.session_data=xyz"
    );
  });

  test("a refresh replaces the value and keeps other cookies", () => {
    const first = applySetCookies({}, ["a=1", "b=2"], NOW);
    const refreshed = applySetCookies(first, ["a=3; Max-Age=60"], NOW);
    expect(cookieHeader(refreshed, NOW)).toBe("a=3; b=2");
  });

  test("sign-out deletions remove cookies", () => {
    const signedIn = applySetCookies({}, ["a=1", "b=2", "c=3"], NOW);
    const signedOut = applySetCookies(
      signedIn,
      ["a=; Max-Age=0", "b=gone; Expires=Thu, 01 Jan 1970 00:00:00 GMT"],
      NOW
    );
    expect(cookieHeader(signedOut, NOW)).toBe("c=3");
  });

  test("expired cookies are never sent", () => {
    const cookies = applySetCookies({}, ["a=1; Max-Age=10"], NOW);
    expect(cookieHeader(cookies, NOW + 11_000)).toBe("");
  });

  test("ignores malformed headers", () => {
    expect(
      applySetCookies({}, ["no-equals", "=value", "bad name=1"], NOW)
    ).toEqual({});
  });
});

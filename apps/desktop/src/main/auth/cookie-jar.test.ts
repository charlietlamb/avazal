import { describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applySetCookies,
  type Cipher,
  cookieHeader,
  openCookieJar,
} from "./cookie-jar";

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

const cipher: Cipher = {
  available: () => Promise.resolve(true),
  decrypt: (data) =>
    Promise.resolve(Buffer.from(data.toString(), "base64").toString()),
  encrypt: (text) =>
    Promise.resolve(Buffer.from(Buffer.from(text).toString("base64"))),
};

const jarFile = () => join(mkdtempSync(join(tmpdir(), "cookie-jar-")), "s.bin");

const quietly = async <A>(run: () => Promise<A>) => {
  const logged = spyOn(console, "error").mockImplementation(() => undefined);
  try {
    return { result: await run(), logged: logged.mock.calls.length };
  } finally {
    logged.mockRestore();
  }
};

describe("stored cookie jar", () => {
  test("a saved session is there after a restart", async () => {
    const file = jarFile();
    const jar = await openCookieJar(file, cipher);
    jar.merge(["avazal.session_token=abc; Path=/"]);
    expect(jar.writing()).toBe(true);
    await jar.flushed();
    expect(jar.writing()).toBe(false);
    expect((await openCookieJar(file, cipher)).header()).toBe(
      "avazal.session_token=abc"
    );
  });

  test("a first launch starts empty without logging", async () => {
    const { result, logged } = await quietly(() =>
      openCookieJar(jarFile(), cipher)
    );
    expect([result.header(), logged]).toEqual(["", 0]);
  });

  test("an unreadable or malformed file starts empty and is logged", async () => {
    const malformed = jarFile();
    writeFileSync(
      malformed,
      Buffer.from(JSON.stringify({ a: 1 })).toString("base64")
    );
    const failing: Cipher = {
      ...cipher,
      decrypt: () => Promise.reject(new Error("keychain locked")),
    };
    const { result, logged } = await quietly(() =>
      Promise.all([
        openCookieJar(malformed, cipher),
        openCookieJar(malformed, failing),
      ])
    );
    expect([result.map((jar) => jar.header()), logged]).toEqual([["", ""], 2]);
  });
});

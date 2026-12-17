import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { DESKTOP_ORIGIN } from "@avazal/schema/desktop/bridge";
import { FastCheck } from "effect";
import { isAppUrl } from "../security";
import {
  challengeOf,
  decodeHandoff,
  makeDesktopAuth,
  parseDeepLink,
} from "./auth";
import { applySetCookies, cookieHeader } from "./cookie-jar";

const fakeJar = () => {
  let cookies = {};
  return {
    header: () => cookieHeader(cookies),
    merge: (headers: readonly string[]) => {
      cookies = applySetCookies(cookies, headers);
    },
    clear: () => {
      cookies = {};
    },
    flushed: () => Promise.resolve(),
    onChange: () => () => undefined,
    writing: () => false,
  };
};

const handoffToken = (identifier: string, state: string) =>
  Buffer.from(JSON.stringify({ identifier, state })).toString("base64url");

describe("deep links", () => {
  test("reads the sign-in callback", () => {
    expect(
      parseDeepLink("com.avazal.desktop://auth/callback#token=abc")
    ).toEqual({
      kind: "callback",
      token: "abc",
    });
  });

  test("reads app paths and rejects anything else", () => {
    expect(
      parseDeepLink("com.avazal.desktop://open?path=%2Fsettings%2Fmailboxes")
    ).toEqual({ kind: "open", path: "/w/settings/mailboxes" });
    expect(
      parseDeepLink("com.avazal.desktop://open?path=%2Fsettings%2Fmembers")
    ).toEqual({ kind: "open", path: "/w/settings/members" });
    expect(
      parseDeepLink("com.avazal.desktop://open?path=https://evil")
    ).toEqual({
      kind: "unknown",
    });
    expect(parseDeepLink("https://avazal.com/auth/callback#token=x")).toEqual({
      kind: "unknown",
    });
    expect([
      parseDeepLink(
        "com.avazal.desktop.dev://open?path=%2Fchat",
        "com.avazal.desktop.dev"
      ),
      parseDeepLink(
        "com.avazal.desktop://open?path=%2Fchat",
        "com.avazal.desktop.dev"
      ),
    ]).toEqual([{ kind: "open", path: "/w/chat" }, { kind: "unknown" }]);
    expect(parseDeepLink("not a url")).toEqual({ kind: "unknown" });
    expect(
      ["%2F%2Fevil.com", "%2F%5Cevil.com"].map((path) =>
        parseDeepLink(`com.avazal.desktop://open?path=${path}`)
      )
    ).toEqual([{ kind: "unknown" }, { kind: "unknown" }]);
  });

  test("only opens paths inside the app", () => {
    const link = FastCheck.oneof(
      FastCheck.string(),
      FastCheck.webUrl(),
      FastCheck.string().map(
        (path) => `com.avazal.desktop://open?path=${encodeURIComponent(path)}`
      ),
      FastCheck.webPath().map(
        (path) => `com.avazal.desktop://open?path=${encodeURIComponent(path)}`
      ),
      FastCheck.string().map(
        (token) => `com.avazal.desktop://auth/callback#token=${token}`
      )
    );
    FastCheck.assert(
      FastCheck.property(link, (raw) => {
        const parsed = parseDeepLink(raw);
        if (parsed.kind === "open") {
          const target = new URL(`${DESKTOP_ORIGIN}${parsed.path}`);
          expect(target.protocol).toBe("app:");
          expect(target.host).toBe("avazal");
          expect(isAppUrl(target.href)).toBe(true);
        }
      }),
      { numRuns: 3000, seed: 7 }
    );
  });

  test("decodes the handoff code", () => {
    expect(decodeHandoff(handoffToken("id", "st"))).toEqual({
      identifier: "id",
      state: "st",
    });
    expect(decodeHandoff("garbage")).toBeNull();
    expect(decodeHandoff("%E0%A4%A")).toBeNull();
    expect(
      decodeHandoff(
        Buffer.from(JSON.stringify({ identifier: 1, state: "st" })).toString(
          "base64url"
        )
      )
    ).toBeNull();
  });

  test("uses an S256 challenge", () => {
    expect(challengeOf("verifier")).toBe(
      createHash("sha256").update("verifier").digest("base64url")
    );
  });
});

describe("desktop auth", () => {
  const setup = () => {
    const opened: string[] = [];
    const posts: { url: string; body: unknown; cookie: string | null }[] = [];
    const jar = fakeJar();
    const auth = makeDesktopAuth({
      apiUrl: "http://api.test",
      webUrl: "http://web.test",
      jar,
      openExternal: (url) => {
        opened.push(url);
        return Promise.resolve();
      },
      post: (url, init) => {
        const headers = new Headers(init.headers);
        posts.push({
          url,
          body: JSON.parse(String(init.body)),
          cookie: headers.get("cookie"),
        });
        return Promise.resolve(
          url.endsWith("/link-ticket")
            ? Response.json({ ticket: "t1" })
            : new Response(JSON.stringify({ token: "s" }), {
                headers: {
                  "set-cookie":
                    "avazal.session_token=desktop; Path=/; HttpOnly",
                },
              })
        );
      },
    });
    return { auth, opened, posts, jar };
  };

  test("opens the browser with PKCE and exchanges the code with the verifier", async () => {
    const { auth, opened, posts, jar } = setup();
    await auth.requestSignIn({ flow: "signIn" });
    const url = new URL(opened[0] ?? "");
    expect(url.origin + url.pathname).toBe("http://web.test/desktop/sign-in");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const state = url.searchParams.get("state") ?? "";
    await auth.completeSignIn(handoffToken("code-1", state));
    const exchange = posts[0];
    expect(exchange?.url).toBe("http://api.test/api/auth/electron/token");
    const body = exchange?.body as { code_verifier: string; token: string };
    expect(body.token).toBe("code-1");
    expect(challengeOf(body.code_verifier)).toBe(
      url.searchParams.get("code_challenge") ?? ""
    );
    expect(jar.header()).toBe("avazal.session_token=desktop");
  });

  test("a code can be redeemed once and only for a state it started", async () => {
    const { auth, opened } = setup();
    await auth.requestSignIn({ flow: "signIn" });
    const state = new URL(opened[0] ?? "").searchParams.get("state") ?? "";
    await auth.completeSignIn(handoffToken("code-1", state));
    await expect(
      auth.completeSignIn(handoffToken("code-1", state))
    ).rejects.toMatchObject({
      _tag: "SignInLinkExpired",
      message: "This sign-in link has expired. Try again.",
    });
    await expect(
      auth.completeSignIn(handoffToken("x", "unknown"))
    ).rejects.toMatchObject({ _tag: "SignInLinkExpired" });
  });

  test("returns to the page that started sign-in, never off the app", async () => {
    const { auth, opened } = setup();
    const returns = [
      [
        "/oauth/ledger?client_id=c&state=s",
        "/oauth/ledger?client_id=c&state=s",
      ],
      [undefined, "/w"],
      ["/settings/api-keys", "/w/settings/api-keys"],
      ["//evil.test/x", "/w"],
      ["https://evil.test/x", "/w"],
      ["/\\evil.test/x", "/w"],
      ["/x/..//evil.test/x", "/w"],
      ["/x/../\\evil.test/x", "/w"],
      ["/x/../%2F%2Fevil.test", "/%2F%2Fevil.test"],
    ] as const;
    for (const [index, [returnTo, expected]] of returns.entries()) {
      await auth.requestSignIn({ flow: "signIn", returnTo });
      const state =
        new URL(opened[index] ?? "").searchParams.get("state") ?? "";
      expect(await auth.completeSignIn(handoffToken("code", state))).toBe(
        expected
      );
      expect(new URL(opened[index] ?? "").search).not.toContain("evil");
    }
  });

  test("links Gmail through a ticket on the web origin", async () => {
    const { auth, opened, posts, jar } = setup();
    jar.merge(["avazal.session_token=desktop"]);
    await auth.requestLink({
      callbackPath: "/settings/mailboxes",
      errorPath: "/x",
    });
    expect(posts[0]?.url).toBe("http://api.test/api/auth/desktop/link-ticket");
    expect(posts[0]?.cookie).toBe("avazal.session_token=desktop");
    expect(opened[0]).toBe("http://web.test/api/auth/desktop/link?ticket=t1");
  });

  test("reports a rejected sign-in exchange with its HTTP status", async () => {
    const opened: string[] = [];
    const auth = makeDesktopAuth({
      apiUrl: "http://api.test",
      webUrl: "http://web.test",
      jar: fakeJar(),
      openExternal: (url) => {
        opened.push(url);
        return Promise.resolve();
      },
      post: async () => new Response(null, { status: 403 }),
    });
    await auth.requestSignIn({ flow: "signIn" });
    const state = new URL(opened[0] ?? "").searchParams.get("state") ?? "";
    await expect(
      auth.completeSignIn(handoffToken("code", state))
    ).rejects.toMatchObject({
      _tag: "DesktopAuthRejected",
      path: "/api/auth/electron/token",
      status: 403,
    });
  });

  test("a link ticket response without a ticket fails the link", async () => {
    const opened: string[] = [];
    const auth = makeDesktopAuth({
      apiUrl: "http://api.test",
      webUrl: "http://web.test",
      jar: fakeJar(),
      openExternal: (url) => {
        opened.push(url);
        return Promise.resolve();
      },
      post: () => Promise.resolve(Response.json({})),
    });
    await expect(
      auth.requestLink({ callbackPath: "/x", errorPath: "/y" })
    ).rejects.toThrow();
    expect(opened).toEqual([]);
  });
});

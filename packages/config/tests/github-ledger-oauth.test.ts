import { expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { ConfigProvider, Effect, Option, Redacted } from "effect";
import { githubAppConfig } from "../src/github-app";
import {
  exchangeGithubLedgerCode,
  githubLedgerAuthorizationUrl,
  githubPkceVerifier,
  ledgerGithubOAuthConfig,
} from "../src/github-ledger-oauth";

const PKCE_VERIFIER = /^[a-zA-Z0-9_-]{43}$/;

const fromConfig = (values: Record<string, string>) =>
  Effect.runPromise(
    Effect.withConfigProvider(
      ledgerGithubOAuthConfig,
      ConfigProvider.fromMap(new Map(Object.entries(values)))
    )
  );

test("Workspace GitHub credentials never enable Ledger authorization", async () => {
  const config = await fromConfig({
    GITHUB_CLIENT_ID: "workspace-client",
    GITHUB_CLIENT_SECRET: "workspace-secret",
    GITHUB_APP_CLIENT_ID: "workspace-connect-client",
    GITHUB_APP_CLIENT_SECRET: "workspace-connect-secret",
  });
  expect(Option.isNone(config)).toBe(true);
});

test.each([
  "LEDGER_SITE_ORIGIN",
  "LEDGER_GITHUB_WEB_ORIGIN",
])("invalid %s disables Ledger OAuth without failing its config load", async (key) => {
  const config = await fromConfig({
    LEDGER_GITHUB_CLIENT_ID: "ledger-client",
    LEDGER_GITHUB_CLIENT_SECRET: "ledger-secret",
    [key]: "https://example.com",
  });
  expect(Option.isNone(config)).toBe(true);
});

test.each([
  ["GITHUB_APP_ID", "invalid"],
  ["GITHUB_API_ORIGIN", "https://example.com"],
])("invalid %s disables shared app config without failing startup", async (key, value) => {
  const readApp = (overrides: Record<string, string>) =>
    Effect.runPromise(
      Effect.withConfigProvider(
        githubAppConfig,
        ConfigProvider.fromMap(
          new Map(
            Object.entries({
              GITHUB_APP_ID: "42",
              GITHUB_APP_SLUG: "fixture",
              GITHUB_APP_PRIVATE_KEY: "fixture-private-key",
              ...overrides,
            })
          )
        )
      )
    );
  expect(Option.getOrThrow(await readApp({})).apiOrigin).toBe(
    "https://api.github.com"
  );
  expect(Option.isNone(await readApp({ [key]: value }))).toBe(true);
});

test("Ledger authorizes and exchanges a code with S256, fixed callback and namespaced credentials", async () => {
  const config = Option.getOrThrow(
    await fromConfig({
      LEDGER_GITHUB_CLIENT_ID: "ledger-client",
      LEDGER_GITHUB_CLIENT_SECRET: "ledger-secret",
      LEDGER_GITHUB_WEB_ORIGIN: "http://127.0.0.1:4000",
      LEDGER_SITE_ORIGIN: "http://127.0.0.1:3000",
    })
  );
  const verifier = githubPkceVerifier();
  expect(verifier).toMatch(PKCE_VERIFIER);
  const authorization = new URL(
    githubLedgerAuthorizationUrl(config, { state: "ledger_fixture", verifier })
  );
  const callback = "http://127.0.0.1:3000/api/ledger/github/callback";
  expect(authorization.origin).toBe("http://127.0.0.1:4000");
  expect(authorization.pathname).toBe("/login/oauth/authorize");
  expect(Object.fromEntries(authorization.searchParams)).toEqual({
    client_id: "ledger-client",
    redirect_uri: callback,
    state: "ledger_fixture",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });

  const respond = (input: RequestInfo | URL, init?: RequestInit) => {
    expect(input).toBe("http://127.0.0.1:4000/login/oauth/access_token");
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("error");
    expect(init?.headers).toEqual({ accept: "application/json" });
    expect(Object.fromEntries(init?.body as URLSearchParams)).toEqual({
      client_id: "ledger-client",
      client_secret: "ledger-secret",
      redirect_uri: callback,
      code: "fixture-code",
      code_verifier: verifier,
    });
    return Promise.resolve(Response.json({ access_token: "fixture-token" }));
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  try {
    const token = await Effect.runPromise(
      exchangeGithubLedgerCode(config, { code: "fixture-code", verifier })
    );
    expect(Redacted.value(token)).toBe("fixture-token");
  } finally {
    fetch.mockRestore();
  }
});

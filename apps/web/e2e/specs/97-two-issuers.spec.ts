import { type APIRequestContext, expect, test } from "@playwright/test";
import { stackQuery } from "../support";
import {
  connect,
  exchange,
  grant,
  issuers,
  ledger,
  mcpStatus,
  metadataUrl,
  refresh,
  register,
  revoke,
  setCookies,
  WEB,
  workspace,
} from "../two-issuers";

const CROSS_ISSUER = ["invalid_client", "invalid_grant"];
const pairs = [
  [workspace, ledger],
  [ledger, workspace],
] as const;

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

let browser: APIRequestContext;
let api: APIRequestContext;

test.beforeEach(async ({ playwright }) => {
  browser = await playwright.request.newContext();
  api = await playwright.request.newContext();
  const signedIn = await browser.post(`${WEB}/api/dev/sign-in`, {
    timeout: 120_000,
  });
  expect(signedIn.ok(), "test org sign-in").toBe(true);
});

test.afterEach(async () => {
  await browser.dispose();
  await api.dispose();
});

test("each issuer serves RFC 8414 metadata at its path-qualified URL naming its exact issuer", async () => {
  expect(workspace.issuer).not.toBe(ledger.issuer);
  for (const issuer of issuers) {
    const metadata = await api.get(metadataUrl(issuer));
    expect(metadata.ok(), issuer.name).toBe(true);
    expect(await metadata.json()).toMatchObject({
      issuer: issuer.issuer,
      authorization_endpoint: `${issuer.issuer}/oauth2/authorize`,
      token_endpoint: `${issuer.issuer}/oauth2/token`,
      registration_endpoint: `${issuer.issuer}/oauth2/register`,
      code_challenge_methods_supported: ["S256"],
    });
  }
});

for (const issuer of issuers) {
  test(`${issuer.name}: DCR, PKCE code exchange, refresh and revocation`, async () => {
    const tokens = await connect(browser, api, issuer);
    expect(tokens.access.startsWith(issuer.access)).toBe(true);
    expect(await mcpStatus(api, issuer, tokens.access)).toBe(200);

    const rotated = await refresh(api, issuer, tokens.clientId, tokens.refresh);
    expect(rotated.status).toBe(200);
    expect(rotated.body.refresh_token).not.toBe(tokens.refresh);
    const next = rotated.body.access_token as string;
    expect(await mcpStatus(api, issuer, next)).toBe(200);

    expect((await revoke(api, issuer, tokens.clientId, next)).ok()).toBe(true);
    expect(await mcpStatus(api, issuer, next)).toBe(401);
  });
}

test("a token from one issuer is refused by the other's resource", async () => {
  for (const [from, to] of pairs) {
    const { access } = await connect(browser, api, from);
    expect(await mcpStatus(api, to, access), from.name).toBe(401);
    expect(await mcpStatus(api, from, access), from.name).toBe(200);
  }
});

test("a code or refresh token from one issuer fails at the other", async () => {
  for (const [from, to] of pairs) {
    const code = await exchange(
      api,
      to,
      await grant(browser, from, await register(api, from))
    );
    expect(CROSS_ISSUER, `${from.name} code`).toContain(code.body.error);

    const tokens = await connect(browser, api, from);
    const refreshed = await refresh(api, to, tokens.clientId, tokens.refresh);
    expect(CROSS_ISSUER, `${from.name} refresh`).toContain(
      refreshed.body.error
    );
    expect(
      (await refresh(api, from, tokens.clientId, tokens.refresh)).status
    ).toBe(200);
  }
});

test("a token request without resource, or with the other product's resource, fails", async () => {
  for (const [issuer, other] of pairs) {
    const clientId = await register(api, issuer);
    for (const resource of [null, other.resource]) {
      const refused = await exchange(
        api,
        issuer,
        await grant(browser, issuer, clientId),
        resource
      );
      expect(refused.status, `${issuer.name} resource ${resource}`).toBe(400);
    }
  }
});

test("the ledger reads the Workspace session without writing it, and tokens outlive it and revoke only on their issuer", async () => {
  for (const path of [
    "/sign-in/magic-link",
    "/sign-in/social",
    "/sign-up/email",
  ]) {
    expect(
      (await browser.post(`${ledger.issuer}${path}`, { data: {} })).status()
    ).toBe(404);
  }
  expect((await browser.get(`${ledger.issuer}/get-session`)).status()).toBe(
    404
  );

  const sessions = () =>
    stackQuery("SELECT token, updated_at, expires_at FROM session ORDER BY 1");
  const before = await sessions();
  const ledgerTokens = await connect(browser, api, ledger);
  expect(await sessions()).toEqual(before);
  for (const response of ledgerTokens.responses) {
    expect(setCookies(response.headersArray()), response.url()).toEqual([]);
  }
  const workspaceTokens = await connect(browser, api, workspace);

  const signedOut = await browser.post(`${WEB}/api/auth/sign-out`, {
    headers: { origin: WEB },
  });
  expect(signedOut.ok()).toBe(true);

  for (const [issuer, tokens, other] of [
    [ledger, ledgerTokens, workspace],
    [workspace, workspaceTokens, ledger],
  ] as const) {
    expect(await mcpStatus(api, issuer, tokens.access)).toBe(200);
    await revoke(api, other, tokens.clientId, tokens.access);
    expect(await mcpStatus(api, issuer, tokens.access)).toBe(200);
    expect(
      (await revoke(api, issuer, tokens.clientId, tokens.access)).ok()
    ).toBe(true);
    expect(await mcpStatus(api, issuer, tokens.access)).toBe(401);
  }
});

test("neither issuer answers on the other's path", async () => {
  for (const [origin, path] of [
    [process.env.LEDGER_API_ORIGIN, "/api/auth"],
    [process.env.AUTH_SERVER_URL, "/api/ledger/auth"],
  ]) {
    for (const endpoint of ["/oauth2/register", "/oauth2/token"]) {
      const response = await api.post(`${origin}${path}${endpoint}`, {
        data: {},
      });
      expect(response.status(), `${origin}${path}${endpoint}`).toBe(404);
    }
  }
});

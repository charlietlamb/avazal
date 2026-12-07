import { type APIRequestContext, expect, test } from "@playwright/test";
import { stackQuery } from "../support";
import {
  connect,
  discover,
  exchange,
  grant,
  issuers,
  ledger,
  mcpStatus,
  refresh,
  register,
  revoke,
  send,
  WEB,
  workspace,
} from "../two-issuers";

const CROSS_ISSUER = ["invalid_client", "invalid_grant"];
const RESOURCE_METADATA = /resource_metadata="([^"]+)"/;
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
    const metadata = await discover(api, issuer);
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
      (
        await send(browser.post(`${ledger.issuer}${path}`, { data: {} }))
      ).status()
    ).toBe(404);
  }
  expect(
    (await send(browser.get(`${ledger.issuer}/get-session`))).status()
  ).toBe(404);

  const sessions = () => stackQuery("SELECT * FROM session ORDER BY id");
  const before = await sessions();
  const ledgerTokens = await connect(browser, api, ledger);
  expect((await discover(browser, ledger)).ok()).toBe(true);
  const refreshed = await refresh(
    api,
    ledger,
    ledgerTokens.clientId,
    ledgerTokens.refresh
  );
  expect(refreshed.status).toBe(200);
  expect(await sessions()).toEqual(before);
  const ledgerAccess = refreshed.body.access_token as string;

  const workspaceTokens = await connect(browser, api, workspace);
  const { cookies } = await browser.storageState();
  const sessionCookie = cookies.find(({ name }) =>
    name.endsWith("session_token")
  );
  const sessionToken = decodeURIComponent(sessionCookie?.value ?? "").split(
    "."
  )[0];
  const sessionRow = () =>
    stackQuery("SELECT id FROM session WHERE token = $1", [sessionToken]);
  expect(await sessionRow()).toHaveLength(1);
  const signedOut = await browser.post(`${WEB}/api/auth/sign-out`, {
    headers: { origin: WEB },
  });
  expect(signedOut.ok()).toBe(true);
  expect(await sessionRow()).toEqual([]);
  const stale = await api.get(`${WEB}/api/auth/get-session`, {
    headers: { cookie: `${sessionCookie?.name}=${sessionCookie?.value}` },
  });
  expect(await stale.json()).toBeNull();

  for (const [issuer, clientId, access, other] of [
    [ledger, ledgerTokens.clientId, ledgerAccess, workspace],
    [workspace, workspaceTokens.clientId, workspaceTokens.access, ledger],
  ] as const) {
    expect(await mcpStatus(api, issuer, access)).toBe(200);
    await revoke(api, other, clientId, access);
    expect(await mcpStatus(api, issuer, access)).toBe(200);
    expect((await revoke(api, issuer, clientId, access)).ok()).toBe(true);
    expect(await mcpStatus(api, issuer, access)).toBe(401);
  }
});

test("each MCP path points discovery at its own issuer and never the other's", async () => {
  for (const [issuer, other] of pairs) {
    const challenge = await api.post(issuer.resource, {
      headers: { accept: "application/json, text/event-stream" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(challenge.status(), issuer.name).toBe(401);
    const metadataUrl = challenge
      .headers()
      ["www-authenticate"]?.match(RESOURCE_METADATA)?.[1];
    expect(metadataUrl, issuer.name).toBeTruthy();
    const metadata = await (await api.get(metadataUrl ?? "")).json();
    expect(metadata.resource, issuer.name).toBe(issuer.resource);
    expect(metadata.authorization_servers, issuer.name).toEqual([
      issuer.issuer,
    ]);
    expect(metadata.authorization_servers).not.toContain(other.issuer);
  }
});

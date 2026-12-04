import { createHash, randomBytes } from "node:crypto";
import {
  type APIResponse,
  expect,
  request as newRequest,
  type Response,
  test,
} from "@playwright/test";
import { expectHydrated } from "../hydration";
import { shoot } from "../oauth-shots";
import { signInWithTestOrg } from "../support";

const LEDGER_API = process.env.LEDGER_API_ORIGIN ?? "";
const RESOURCE = `${LEDGER_API}/mcp`;
const REDIRECT = "http://127.0.0.1:33420/callback";
const CLIENT = "E2E ledger client";
const SCOPE = "ledger:read offline_access";
const CONSENT_PAGE = /\/oauth\/ledger\?/;

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const cookiesOf = (headers: readonly { readonly name: string }[]) =>
  headers.filter(({ name }) => name.toLowerCase() === "set-cookie");

const setCookie = (response: APIResponse) => cookiesOf(response.headersArray());

const toolsList = (token: string) =>
  fetch(RESOURCE, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });

test("the ledger issuer runs on www by path, shares the Workspace sign-in and never sets a cookie", async ({
  page,
  baseURL,
}) => {
  const issuer = `${baseURL}/api/ledger/auth`;
  const api = await newRequest.newContext({ baseURL });
  const issuerResponses: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.includes("/api/ledger/auth")) {
      issuerResponses.push(response);
    }
  });

  const discovered = await api.get(
    "/.well-known/oauth-authorization-server/api/ledger/auth"
  );
  expect(discovered.ok()).toBe(true);
  const metadata = await discovered.json();
  expect(metadata.issuer).toBe(issuer);
  expect(metadata.authorization_endpoint).toBe(`${issuer}/oauth2/authorize`);
  expect(metadata.token_endpoint).toBe(`${issuer}/oauth2/token`);
  expect(setCookie(discovered)).toEqual([]);

  for (const path of [
    "/sign-in/magic-link",
    "/sign-in/social",
    "/sign-up/email",
  ]) {
    expect(
      (await api.post(`/api/ledger/auth${path}`, { data: {} })).status()
    ).toBe(404);
  }
  expect((await api.get("/api/ledger/auth/get-session")).status()).toBe(404);

  const registered = await api.post(metadata.registration_endpoint, {
    data: {
      client_name: CLIENT,
      redirect_uris: [REDIRECT],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
  });
  expect(registered.ok()).toBe(true);
  expect(setCookie(registered)).toEqual([]);
  const { client_id: clientId } = await registered.json();

  const verifier = randomBytes(32).toString("base64url");
  const authorize = new URL(metadata.authorization_endpoint);
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope: SCOPE,
    state: "ledger-state",
    resource: RESOURCE,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();

  await page.goto(authorize.href);
  await expect(page).toHaveURL(CONSENT_PAGE);
  const google = page.getByRole("button", { name: "Continue with Google" });
  await expect(
    page.getByRole("heading", { name: `Sign in to connect ${CLIENT}` })
  ).toBeVisible({ timeout: 30_000 });
  await expectHydrated(google);
  await shoot(page, "ledger-oauth-sign-in");

  const ledgerPage = new URL(page.url());
  const current = `${ledgerPage.pathname}${ledgerPage.search}`;
  const socialBodies: unknown[] = [];
  await page.route("**/api/auth/sign-in/social", (route) => {
    socialBodies.push(route.request().postDataJSON());
    return route.fulfill({
      json: { redirect: true, url: `${ledgerPage.href}#google` },
    });
  });
  await google.click();
  await expect.poll(() => socialBodies.length).toBe(1);
  expect(socialBodies[0]).toEqual({
    provider: "google",
    callbackURL: current,
    errorCallbackURL: expect.any(String),
  });
  await expect(page).toHaveURL(`${ledgerPage.href}#google`);
  await page.unroute("**/api/auth/sign-in/social");

  await signInWithTestOrg(page);
  await page.goto(authorize.href);
  await expect(
    page.getByRole("heading", { name: `${CLIENT} wants to access Avazal` })
  ).toBeVisible();
  const access = page.getByRole("group", { name: "Access" });
  await expect(access.getByRole("listitem")).toHaveText([
    "Read events and chains",
    "Stay connected when you're away",
  ]);
  await shoot(page, "ledger-oauth-consent");

  await page.route(`${REDIRECT}**`, (route) =>
    route.fulfill({
      body: "You can close this tab.",
      contentType: "text/plain",
    })
  );
  await page.getByRole("button", { name: "Allow access" }).click();
  await page.waitForURL((url) => url.href.startsWith(REDIRECT));
  const returned = new URL(page.url()).searchParams;
  expect(returned.get("state")).toBe("ledger-state");
  expect(returned.get("iss")).toBe(issuer);
  const code = returned.get("code") ?? "";
  expect(code).not.toBe("");

  const exchanged = await api.post(metadata.token_endpoint, {
    form: {
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT,
      client_id: clientId,
      code_verifier: verifier,
      resource: RESOURCE,
    },
  });
  expect(exchanged.ok()).toBe(true);
  expect(setCookie(exchanged)).toEqual([]);
  const tokens = await exchanged.json();
  expect(tokens.access_token.startsWith("avl_at_")).toBe(true);
  expect(tokens.refresh_token.startsWith("avl_rt_")).toBe(true);

  expect((await toolsList(tokens.access_token)).status).toBe(200);
  const workspaceMcp = await api.post("/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${tokens.access_token}`,
    },
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });
  expect(workspaceMcp.status()).toBe(401);

  const refreshed = await api.post(metadata.token_endpoint, {
    form: {
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
      client_id: clientId,
      resource: RESOURCE,
    },
  });
  expect(refreshed.ok()).toBe(true);
  const renewed = await refreshed.json();
  expect((await toolsList(renewed.access_token)).status).toBe(200);

  const revoked = await api.post(metadata.revocation_endpoint, {
    form: {
      token: renewed.access_token,
      token_type_hint: "access_token",
      client_id: clientId,
    },
  });
  expect(revoked.ok()).toBe(true);
  expect((await toolsList(renewed.access_token)).status).toBe(401);

  expect(issuerResponses.length).toBeGreaterThan(0);
  for (const response of issuerResponses) {
    expect(cookiesOf(await response.headersArray()), response.url()).toEqual(
      []
    );
  }
  await api.dispose();
});

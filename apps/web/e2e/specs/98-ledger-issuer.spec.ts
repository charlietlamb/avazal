import {
  expect,
  request as newRequest,
  type Response,
  test,
} from "@playwright/test";
import { expectHydrated } from "../hydration";
import { shoot } from "../oauth-shots";
import { signInWithTestOrg } from "../support";
import {
  authorizeUrl,
  exchange,
  ledger,
  mcpStatus,
  metadataUrl,
  pkce,
  REDIRECT,
  register,
  STATE,
  setCookies,
} from "../two-issuers";

const CLIENT = `E2E ${ledger.name} client`;
const CONSENT_PAGE = /\/oauth\/ledger\?/;
const GOOGLE_AUTHORIZE = "https://accounts.google.com/**";

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

test("the ledger issuer runs on www by path, shares the Workspace sign-in and never sets a cookie", async ({
  page,
}) => {
  const api = await newRequest.newContext();
  const issuerResponses: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.includes("/api/ledger/auth")) {
      issuerResponses.push(response);
    }
  });

  expect((await (await api.get(metadataUrl(ledger))).json()).issuer).toBe(
    ledger.issuer
  );
  const clientId = await register(api, ledger);
  const { verifier, challenge } = pkce();
  const authorize = authorizeUrl(ledger, clientId, challenge);

  await page.goto(authorize);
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
    return route.continue();
  });
  await page.route(GOOGLE_AUTHORIZE, (route) =>
    route.fulfill({ body: "Google authorization would open here" })
  );
  const consent = page.waitForRequest(GOOGLE_AUTHORIZE);
  await google.click();
  const authorization = new URL((await consent).url());
  expect(
    authorization.searchParams.get("scope")?.split(" ").toSorted()
  ).toEqual(["email", "openid", "profile"]);
  expect(authorization.searchParams.get("include_granted_scopes")).toBe(
    "false"
  );
  expect(authorization.searchParams.get("state")).toBeTruthy();
  expect(authorization.searchParams.get("code_challenge")).toBeTruthy();
  expect(authorization.searchParams.get("code_challenge_method")).toBe("S256");
  await expect.poll(() => socialBodies.length).toBe(1);
  expect(socialBodies[0]).toEqual({
    provider: "google",
    callbackURL: current,
    errorCallbackURL: expect.any(String),
  });
  await expect(page).toHaveURL(authorization.href);
  await page.unroute("**/api/auth/sign-in/social");

  await signInWithTestOrg(page);
  await page.goto(authorize);
  await expect(
    page.getByRole("heading", { name: `Connect ${CLIENT}` })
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
  expect(returned.get("state")).toBe(STATE);
  expect(returned.get("iss")).toBe(ledger.issuer);

  const exchanged = await exchange(api, ledger, {
    clientId,
    code: returned.get("code") ?? "",
    verifier,
  });
  expect(exchanged.status).toBe(200);
  expect(await mcpStatus(api, ledger, exchanged.body.access_token)).toBe(200);

  expect(issuerResponses.length).toBeGreaterThan(0);
  for (const response of issuerResponses) {
    expect(setCookies(await response.headersArray()), response.url()).toEqual(
      []
    );
  }
  await api.dispose();
});

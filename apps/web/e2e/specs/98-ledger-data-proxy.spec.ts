import { expect, type Page, type Response, test } from "@playwright/test";
import { sessionToken, signInWithTestOrg, stackQuery } from "../support";
import { setCookies } from "../two-issuers";

const PROXY = "/api/ledger/v1";
const READ = `${PROXY}/people.list`;
const UNKNOWN = `${PROXY}/not.an.operation`;
const GET_SESSION = "/api/auth/get-session";
const SESSION_CACHE = /session_data$/;
const LOADED = 60_000;
const HOUR_MS = 3_600_000;
const REFRESHED_MS = 29 * 24 * HOUR_MS;

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const post = (page: Page, path: string) =>
  page.evaluate(async (url) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return response.status;
  }, path);

const read = (page: Page) => post(page, READ);

const proxiedResponses = (page: Page) => {
  const responses: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith(`${PROXY}/`)) {
      responses.push(response);
    }
  });
  return responses;
};

const openDashboard = async (page: Page) => {
  await page.goto("/log");
  await expect(
    page.getByRole("heading", { level: 1, name: "Log", exact: true })
  ).toBeVisible({ timeout: LOADED });
};

const msUntilExpiry = async (token: string) => {
  const [row] = await stackQuery<{ left: string }>(
    "SELECT extract(epoch FROM expires_at - now()) * 1000 AS left FROM session WHERE token = $1",
    [token]
  );
  return Number(row?.left);
};

test("one Workspace sign-in gives the dashboard a session through the proxy, and no proxied response sets a cookie", async ({
  page,
}) => {
  const responses = proxiedResponses(page);
  await page.goto("/log");
  expect(await read(page)).toBe(401);

  await signInWithTestOrg(page);
  await openDashboard(page);
  expect(await read(page)).toBe(200);
  expect(await post(page, UNKNOWN)).toBe(404);

  const own = responses.filter((response) =>
    [READ, UNKNOWN].includes(new URL(response.url()).pathname)
  );
  expect(own.map((response) => response.status())).toEqual([401, 200, 404]);
  const failedDashboardReads = responses
    .filter((response) => !own.includes(response) && response.status() >= 400)
    .map((response) => `${response.status()} ${response.url()}`);
  expect(failedDashboardReads).toEqual([]);
  for (const response of responses) {
    expect(setCookies(await response.headersArray()), response.url()).toEqual(
      []
    );
  }
});

test("signing out of the Workspace ends the dashboard's session too", async ({
  page,
  baseURL,
}) => {
  await signInWithTestOrg(page);
  await openDashboard(page);
  expect(await read(page)).toBe(200);

  const signedOut = await page.request.post("/api/auth/sign-out", {
    headers: { origin: baseURL ?? "" },
  });
  expect(signedOut.ok()).toBe(true);

  expect(await read(page)).toBe(401);
  await page.goto("/chains");
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible({ timeout: LOADED });
});

test("a session near expiry is refreshed by the dashboard's get-session, never by a ledger read", async ({
  page,
}) => {
  await signInWithTestOrg(page);
  await openDashboard(page);
  const token = await sessionToken(page);
  await stackQuery(
    "UPDATE session SET expires_at = now() + interval '1 hour' WHERE token = $1",
    [token]
  );
  await page.context().clearCookies({ name: SESSION_CACHE });

  const responses = proxiedResponses(page);
  expect(await read(page)).toBe(200);
  expect(await msUntilExpiry(token)).toBeLessThanOrEqual(HOUR_MS);

  const refreshed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === GET_SESSION
  );
  await openDashboard(page);
  expect((await refreshed).ok()).toBe(true);
  await expect.poll(() => msUntilExpiry(token)).toBeGreaterThan(REFRESHED_MS);

  expect(await read(page)).toBe(200);
  for (const response of responses) {
    expect(setCookies(await response.headersArray()), response.url()).toEqual(
      []
    );
  }
});

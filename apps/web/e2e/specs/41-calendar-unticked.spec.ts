import { scopesFor } from "@avazal/schema/providers/capability";
import { expect, type Page, test } from "@playwright/test";
import { gmailControl, threadRow } from "../support";

const HOUR_MS = 3_600_000;
const SYNC_TIMEOUT_MS = 90_000;
const PAGE_LOAD_MS = 10_000;
const STAMP = Date.now();
const GMAIL = `una.${STAMP}@northwind.example`;
const FIRST_THREAD = `Unticked calendar ${STAMP}`;
const CALENDAR_SCOPES = scopesFor(["calendar"]).filter((scope) =>
  scope.includes("/auth/calendar")
);
const CONNECT_CALENDAR = "Connect Google Calendar";

const googleReturned = (page: Page) =>
  page.waitForResponse((response) =>
    response.url().includes("/oauth2/callback/gmail")
  );

const connectRow = (page: Page) =>
  page.getByRole("button", { name: "Connect", exact: true });

test.describe.configure({ mode: "serial", timeout: 2 * SYNC_TIMEOUT_MS });

let page: Page;

test.beforeAll(async ({ browser }) => {
  await gmailControl("/deliver", {
    subject: FIRST_THREAD,
    from: "Maya Chen <maya@harborlight.example>",
    text: "Could you send over the signed order form by Friday?",
    labelIds: ["INBOX", "UNREAD"],
    internalDate: Date.now() - HOUR_MS,
  });
  const baseURL = test.info().project.use.baseURL;
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  page = await context.newPage();
  await page.route("**/v1/chat/providers", (route) =>
    route.fulfill({ json: { connectable: [] } })
  );
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(baseURL ?? "").origin },
    data: {
      email: `una.${STAMP}@avazal.test`,
      password: "correct-horse-battery-staple",
      name: "Una Unticked",
    },
  });
  expect(signedUp.status()).toBe(200);
});

test.afterAll(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("unticking Calendar on consent still gives a working inbox", async () => {
  await gmailControl("/sign-in-as", { email: GMAIL });
  await gmailControl("/deny-scopes", { scopes: CALENDAR_SCOPES });
  await page.goto("/w/settings/mailboxes");
  await expect(page.getByText("No mailboxes yet")).toBeVisible();
  const returned = googleReturned(page);
  await page.getByRole("button", { name: "Connect Gmail" }).first().click();
  await returned;
  await page.waitForLoadState("load");
  await expect(async () => {
    await page.goto("/w");
    await expect(threadRow(page, FIRST_THREAD)).toBeVisible({
      timeout: PAGE_LOAD_MS,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});

test("Settings offers Calendar on the connected mailbox", async () => {
  await page.goto("/w/settings/mailboxes");
  await expect(page.getByText("Contacts", { exact: true })).toHaveCount(0);
  await expect(connectRow(page)).toBeVisible();
});

test("the Calendar page connects Calendar afterwards", async () => {
  await page.goto("/w/calendar");
  const consent = page.waitForRequest((request) =>
    request.url().includes("/o/oauth2/v2/auth")
  );
  const returned = googleReturned(page);
  await page.getByRole("button", { name: CONNECT_CALENDAR }).click();
  const requested = new URL((await consent).url()).searchParams.get("scope");
  expect(requested).toContain(CALENDAR_SCOPES[0]);
  await returned;
  await page.waitForLoadState("load");
  await expect(async () => {
    await page.goto("/w/settings/mailboxes");
    const calendar = page
      .getByRole("listitem")
      .filter({ has: page.getByText("Calendar", { exact: true }) });
    await expect(calendar.getByText("Connected", { exact: true })).toBeVisible({
      timeout: PAGE_LOAD_MS,
    });
    await expect(connectRow(page)).toHaveCount(0, { timeout: PAGE_LOAD_MS });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await expect(
    page.getByRole("button", { name: "Give access", exact: true })
  ).toHaveCount(0);
});

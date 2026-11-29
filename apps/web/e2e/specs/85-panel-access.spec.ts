import { scopesFor } from "@avazal/schema/providers/capability";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  addTeammate,
  grantsOf,
  ownerSession,
  PASSWORD,
  themedShots,
} from "../share";
import { gmailControl, sweep, threadRow } from "../support";

const STAMP = Date.now();
const PRIMARY = process.env.E2E_GMAIL_OWNER ?? "olive@northwind.example";
const SHOTS = process.env.PANEL_ACCESS_SHOTS;
const SYNC_TIMEOUT_MS = 60_000;
const TEAMMATE = "Priya Paneltest";
const ASK = `Rollout plan ${STAMP}`;
const KICKOFF = `Mintlify kickoff ${STAMP}`;
const SENDER = "Maya Chen";
const HOUR_MS = 3_600_000;
const THREAD_URL = /thread=(mthr_[^&]+)/;

test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1440, height: 1000 } });

let page: Page;

const atMailHome = (url: URL) => url.pathname === "/";

const todayAt = (hour: number) => {
  const day = new Date();
  day.setUTCHours(hour, 0, 0, 0);
  return day.toISOString();
};

const share = async (panel: Locator, noun: string) => {
  await expect(panel.getByText("Only you")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await panel.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: `Share ${noun}` });
  await dialog
    .getByRole("combobox", { name: "Add people, channels or your workspace" })
    .fill("Priya Panel");
  await dialog.getByRole("option", { name: TEAMMATE }).click();
  await dialog.getByRole("button", { name: `Share with ${TEAMMATE}` }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByText(`Shared with ${TEAMMATE}`)).toBeVisible();
};

const relevel = async (panel: Locator, noun: string, level: string) => {
  await panel.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: `Share ${noun}` });
  const row = dialog.getByRole("button", { name: `Access for ${TEAMMATE}` });
  await expect(row).toContainText("Can view");
  await row.click();
  await page.getByRole("menuitem", { name: level }).click();
  await expect(row).toContainText(level);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
};

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  await gmailControl("/deliver", {
    subject: ASK,
    from: `${SENDER} <maya.${STAMP}@harborlight.example>`,
    labelIds: ["INBOX", "UNREAD"],
    internalDate: Date.now() - 60_000,
    text: "Can you send the rollout plan before Thursday?",
  });
  await gmailControl("/calendar/event", {
    calendarId: PRIMARY,
    summary: KICKOFF,
    start: { dateTime: todayAt(12) },
    end: {
      dateTime: new Date(Date.parse(todayAt(12)) + HOUR_MS).toISOString(),
    },
  });

  const baseURL = test.info().project.use.baseURL;
  const origin = new URL(baseURL ?? "").origin;
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  page = await context.newPage();
  await gmailControl("/sign-in-as", {
    email: `panel.${STAMP}@northwind.example`,
  });
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `panel.${STAMP}@avazal.test`,
      password: PASSWORD,
      name: "Pan Elowner",
    },
  });
  expect(signedUp.status()).toBe(200);
  const link = await page.request.post("/api/auth/oauth2/link", {
    headers: { origin },
    data: {
      providerId: "gmail",
      scopes: [...scopesFor(["mail", "calendar"])],
      callbackURL: `${origin}/`,
    },
  });
  const { url } = (await link.json()) as { url: string };
  await page.goto(url);
  await page.waitForURL(atMailHome);
  const { session } = await ownerSession(page);
  await addTeammate(browser, session.activeOrganizationId, {
    email: `priya.panel.${STAMP}@avazal.test`,
    name: TEAMMATE,
  });
});

test.afterAll(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("the thread reader shows who has access and shares from under the subject", async () => {
  await page.goto("/?tab=needs_reply");
  await threadRow(page, ASK).click({ timeout: SYNC_TIMEOUT_MS });
  const article = page.locator("article");
  await expect(article.locator("h1")).toContainText(ASK);
  await share(article, "thread");
  await themedShots(page, SHOTS, "panel-thread");
  await relevel(article, "thread", "Can reply");
  const id = THREAD_URL.exec(page.url())?.[1] ?? "";
  const grants = await grantsOf(page, "MailThread", id);
  expect(grants.grants.map((grant) => grant.level)).toEqual(["reply"]);
  await page.reload();
  await expect(
    page.locator("article").getByText(`Shared with ${TEAMMATE}`)
  ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
});

test("the contact card shows who has access and shares the contact", async () => {
  const open = page.getByRole("button", {
    name: `Open contact card for ${SENDER}`,
  });
  await expect(async () => {
    await page.goto("/?tab=needs_reply");
    await expect(open).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await open.click();
  const card = page
    .getByRole("dialog")
    .filter({ hasText: "What you know about this person" });
  await share(card, "contact");
  await themedShots(page, SHOTS, "panel-contact");
  await relevel(card, "contact", "Can manage");
  await expect(card.getByText(`Shared with ${TEAMMATE}`)).toBeVisible();
});

test("the event pane shows who has access and shares the event", async () => {
  const block = page.locator(`[data-week-view] [data-event="${KICKOFF}"]`);
  await expect(async () => {
    sweep();
    await page.goto("/calendar");
    await expect(block).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await block.click();
  const pane = page.locator("[data-event-pane]");
  await expect(pane.getByRole("heading", { name: KICKOFF })).toBeVisible();
  await share(pane, "event");
  await themedShots(page, SHOTS, "panel-event");
  await relevel(pane, "event", "Can manage");
  await expect(pane.getByText(`Shared with ${TEAMMATE}`)).toBeVisible();
});

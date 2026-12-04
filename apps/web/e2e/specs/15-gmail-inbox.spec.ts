import { expect, type Page, test } from "@playwright/test";
import {
  gmailControl,
  persistTokenFailures,
  threadRow,
  unreadDots,
} from "../support";

const atMailHome = (url: URL) => url.pathname === "/w";
const HOUR_MS = 3_600_000;
const SYNC_TIMEOUT_MS = 30_000;
const QUEUE_VISIBILITY_MS = 60_000;
const JOB_RETRY_TIMEOUT_MS = QUEUE_VISIBILITY_MS + SYNC_TIMEOUT_MS;
const STAMP = Date.now();

const ASK = `Contract review ${STAMP}`;
const NOTE = `Offsite notes ${STAMP}`;
const DIGEST = `Weekly digest ${STAMP}`;

interface Delivered {
  readonly id: string;
}

test.describe.configure({ mode: "serial" });

let page: Page;
const delivered = new Map<string, string>();

const deliver = async (subject: string, input: Record<string, unknown>) => {
  const message = (await gmailControl("/deliver", {
    subject,
    labelIds: ["INBOX", "UNREAD"],
    internalDate: Date.now() - HOUR_MS,
    ...input,
  })) as Delivered;
  delivered.set(subject, message.id);
};

const gmailLabels = async (subject: string) =>
  ((await gmailControl(
    `/labels?id=${encodeURIComponent(delivered.get(subject) ?? "")}`
  )) as readonly string[] | null) ?? [];

test.beforeAll(async ({ browser }) => {
  await deliver(ASK, {
    from: "Maya Chen <maya@harborlight.example>",
    text: "Hi, could you review the liability cap before Thursday?",
  });
  await deliver(NOTE, {
    from: "Leo Park <leo@kettlebrook.example>",
    text: "Sharing my notes from the offsite for the record. Nothing needed from you.",
  });
  await deliver(DIGEST, {
    from: "Lenny's Newsletter <lenny@substack.example>",
    text: "This week: three pricing teams share what worked.",
    headers: {
      "List-Unsubscribe": "<https://substack.example/unsubscribe>",
      "List-Id": "lenny.substack.example",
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
    email: `ivy.${STAMP}@northwind.example`,
  });
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `ivy.${STAMP}@avazal.test`,
      password: "correct-horse-battery-staple",
      name: "Ivy Inbox",
    },
  });
  expect(signedUp.status()).toBe(200);
  const link = await page.request.post("/api/auth/oauth2/link", {
    headers: { origin },
    data: { providerId: "gmail", callbackURL: `${origin}/` },
  });
  const { url } = (await link.json()) as { url: string };
  await page.goto(url);
  await page.waitForURL(atMailHome);
});

test.afterAll(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("the first import sorts a question into Needs reply, a note into Other and a newsletter into Updates", async () => {
  for (const [tab, subject] of [
    ["needs_reply", ASK],
    ["other", NOTE],
    ["updates", DIGEST],
  ] as const) {
    await expect(async () => {
      await page.goto(`/w?tab=${tab}`);
      await expect(page.locator(`ul[data-view="tab:${tab}"]`)).toBeVisible();
      await expect(threadRow(page, subject)).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: SYNC_TIMEOUT_MS });
  }
});

test("opening a thread marks it read in Gmail and Shift+U marks it unread again", async () => {
  await page.goto("/w?tab=needs_reply");
  const row = threadRow(page, ASK);
  await expect(unreadDots(row)).toHaveCount(1);
  await row.click();
  await expect(page.locator("[data-subject]")).toContainText(ASK);
  await expect
    .poll(() => gmailLabels(ASK), { timeout: SYNC_TIMEOUT_MS })
    .not.toContain("UNREAD");
  await page.keyboard.press("Shift+U");
  await page.keyboard.press("Escape");
  await expect(unreadDots(row)).toHaveCount(1);
  await expect
    .poll(() => gmailLabels(ASK), { timeout: SYNC_TIMEOUT_MS })
    .toContain("UNREAD");
});

test("e archives the thread in Gmail and it stays out of the list", async () => {
  await page.goto("/w?tab=other");
  await threadRow(page, NOTE).click();
  await page.keyboard.press("e");
  await expect
    .poll(() => gmailLabels(NOTE), { timeout: SYNC_TIMEOUT_MS })
    .not.toContain("INBOX");
  await page.goto("/w?tab=other");
  await expect(
    page.locator("ul[aria-label=Threads], [data-design=pane-state]")
  ).toBeAttached();
  await expect(threadRow(page, NOTE)).toHaveCount(0);
});

test("a revoked Gmail token reads as delayed, then asks to reconnect once failures persist", async () => {
  test.setTimeout(JOB_RETRY_TIMEOUT_MS + SYNC_TIMEOUT_MS);
  await gmailControl("/revoke-token", {});
  await page.goto("/w?tab=updates");
  const row = threadRow(page, DIGEST);
  await row.click();
  await expect(page.locator("[data-subject]")).toContainText(DIGEST);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Sync delayed")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await persistTokenFailures({ failures: 3, minutes: 20 });
  await row.click();
  await expect(async () => {
    await page.keyboard.press("Shift+U");
    await page.keyboard.press("Shift+I");
    await expect(
      page.getByText("Gmail needs reconnecting").first()
    ).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: JOB_RETRY_TIMEOUT_MS });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Reconnect", exact: true })
  ).toBeVisible();
});

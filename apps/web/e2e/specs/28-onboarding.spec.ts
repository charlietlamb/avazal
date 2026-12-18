import { scopesFor } from "@avazal/schema/providers/capability";
import { expect, type Page, test } from "@playwright/test";
import { gmailControl, threadRow, toasts } from "../support";

const HOUR_MS = 3_600_000;
const SYNC_TIMEOUT_MS = 30_000;
const PAGE_LOAD_MS = 10_000;
const ROUTED_LOAD_MS = 20_000;
const STAMP = Date.now();
const GMAIL = `ona.${STAMP}@northwind.example`;
const FIRST_THREAD = `Welcome aboard ${STAMP}`;
const CONNECT_SLACK = /Connect Slack/;
const PROVIDERS = "**/v1/chat/providers";

test.describe.configure({ mode: "serial" });

let page: Page;

const routeProviders = async (connectable: readonly string[]) => {
  await page.unroute(PROVIDERS);
  await page.route(PROVIDERS, (route) =>
    route.fulfill({ json: { connectable } })
  );
};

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
  await routeProviders([]);
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(baseURL ?? "").origin },
    data: {
      email: `ona.${STAMP}@avazal.test`,
      password: "correct-horse-battery-staple",
      name: "Ona Onboarding",
    },
  });
  expect(signedUp.status()).toBe(200);
});

test.afterAll(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("a fresh account opens on mail home with one way forward: Connect Gmail", async () => {
  await page.goto("/w");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  await expect(page.getByText("Connect your email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Gmail" })).toHaveCount(
    1
  );
});

test("Connect Gmail runs the Google consent, returns home and the first thread arrives", async () => {
  await gmailControl("/sign-in-as", { email: GMAIL });
  const returned = page.waitForResponse((response) =>
    response.url().includes("/oauth2/callback/gmail")
  );
  const consent = page.waitForRequest((request) =>
    request.url().includes("/o/oauth2/v2/auth")
  );
  await page.getByRole("button", { name: "Connect Gmail" }).click();
  const requested = new URL((await consent).url()).searchParams.get("scope");
  expect((requested ?? "").split(" ").toSorted()).toEqual(
    [...scopesFor(["mail", "calendar"])].toSorted()
  );
  await returned;
  await page.waitForURL((url) => url.pathname === "/w");
  await expect(page.getByRole("button", { name: "Connect Gmail" })).toHaveCount(
    0
  );
  await expect(async () => {
    await page.goto("/w");
    await expect(threadRow(page, FIRST_THREAD)).toBeVisible({
      timeout: PAGE_LOAD_MS,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await expect(page.getByText("Nothing needs a reply")).toHaveCount(0);
});

test("without Slack configured, chat says Slack isn't available and offers no connect action", async () => {
  await page.goto("/w/chat");
  await expect(
    page.getByRole("heading", { name: "Slack isn't switched on yet" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: CONNECT_SLACK })).toHaveCount(
    0
  );
});

test.describe("with Slack configured", () => {
  test.beforeEach(async () => {
    await routeProviders(["slack"]);
  });

  test.afterEach(async () => {
    await routeProviders([]);
  });

  test("chat still offers Slack setup after Gmail is connected", async () => {
    await page.goto("/w/chat");
    await expect(
      page.getByRole("heading", { name: "Connect your Slack" })
    ).toBeVisible({ timeout: ROUTED_LOAD_MS });
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Continue with Slack" })
    ).toBeVisible();
  });

  test("explicit mail, calendar, settings and chat links bypass Slack setup", async () => {
    await page.goto("/w/inbox");
    await expect(threadRow(page, FIRST_THREAD)).toBeVisible();

    await page.goto("/w/calendar");
    await expect(page.locator("[data-design=calendar-sidebar]")).toBeVisible();

    await page.goto("/w/settings/mailboxes");
    await expect(page.getByText(GMAIL, { exact: true })).toBeVisible();

    await page.goto("/w/chat?view=search&q=onboarding");
    await expect(page.locator("[data-design=chat-sidebar]")).toBeVisible();
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/w/chat" && url.searchParams.get("q") === "onboarding"
    );
  });

  test("a refused Slack consent returns to chat with Slack copy and a retry", async () => {
    await page.goto("/w/chat?error=access_denied");
    const toast = toasts(page).filter({
      hasText: "Slack access wasn't granted",
    });
    await expect(toast).toBeVisible({ timeout: ROUTED_LOAD_MS });
    await expect(toast.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(toasts(page).filter({ hasText: "Gmail" })).toHaveCount(0);
    await expect(page).toHaveURL(
      (url) => url.pathname === "/w/chat" && url.search === ""
    );
    await expect(
      page.getByRole("heading", { name: "Connect your Slack" })
    ).toBeVisible();
  });
});

test("Connected accounts lists the new mailbox", async () => {
  await page.goto("/w/settings/mailboxes");
  await expect(page.getByText(GMAIL)).toBeVisible();
  await expect(page.getByText("No mailboxes yet")).toHaveCount(0);
});

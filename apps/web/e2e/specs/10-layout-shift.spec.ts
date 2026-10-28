import { expect, type Page, test } from "@playwright/test";
import {
  expectNoShift,
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  syntheticClick,
  syntheticKey,
  takeShifts,
  takeSkeletons,
} from "../layout-shift";
import { emailFrame, serveRemoteImages, type Tab, threadRow } from "../support";
import { holdRequests } from "../transitions";

const MORE_MESSAGES = /more messages/;
const WAITING_LIST = /\/v1\/mail\/threads\?tab=waiting/;
const THREAD_DETAIL = /\/v1\/mail\/threads\/[^/?]+$/;
const THREAD_ACTION = /\/v1\/mail\/threads\/[^/?]+\/actions$/;
const LABEL_LINK = "a[href*='label=']";
const OPENS_TAB = { opensTab: true } as const;
const VIEWS: readonly string[] = [
  "/inbox?tab=needs_reply",
  "/inbox?tab=waiting",
  "/inbox?tab=updates",
  "/inbox?tab=other",
  "/inbox?folder=drafts",
  "/inbox?folder=rescue",
  "/inbox?folder=scheduled",
  "/settings/profile",
  "/settings/organization",
  "/settings/members",
  "/settings/mailboxes",
  "/settings/labels",
  "/settings/drafts",
  "/settings/senders",
  "/settings/sending-health",
];

const tabLink = (page: Page, label: string) =>
  page.locator("nav[aria-label=Filters] a").filter({ hasText: label });

const listOf = (page: Page, tab: Tab) =>
  page.locator(`ul[data-view="tab:${tab}"] [data-thread]`).first();

const expectFirstLoadStill = async (page: Page, path: string) => {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await settle(page);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `${path} shifted on first load:\n${shiftReport(shifts)}`
  ).toBe(0);
};

test.beforeEach(async ({ page }) => {
  await recordShifts(page);
});

for (const path of VIEWS) {
  test(`first load of ${path} does not shift`, async ({ page }) => {
    await expectFirstLoadStill(page, path);
  });
}

test("first load of a label view does not shift", async ({ page }) => {
  await page.goto("/inbox?tab=needs_reply");
  const href = await page.locator(LABEL_LINK).first().getAttribute("href");
  expect(href).not.toBeNull();
  await expectFirstLoadStill(page, href ?? "");
});

test("the landing page does not shift", async ({ browser }) => {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await recordShifts(page);
  await expectFirstLoadStill(page, "/");
  await context.close();
});

test("switching to a tab that is still loading keeps the list in place", async ({
  page,
}) => {
  const release = await holdRequests(page, WAITING_LIST);
  await page.goto("/inbox?tab=needs_reply");
  await expect(listOf(page, "needs_reply")).toBeVisible();
  await expectNoShift(page, "cold tab switch", async () => {
    await syntheticClick(tabLink(page, "Waiting"));
    await expect(page.locator("ul[data-pending]")).toBeVisible();
    await expect(page.locator("[data-skeleton]")).toHaveCount(0);
    release();
    await expect(listOf(page, "waiting")).toBeVisible();
  });
});

test("switching between visited tabs neither shifts nor shows a skeleton", async ({
  page,
}) => {
  await page.goto("/inbox?tab=needs_reply");
  await expect(listOf(page, "needs_reply")).toBeVisible();
  await settle(page);
  await takeSkeletons(page);
  for (const [label, tab] of [
    ["Waiting", "waiting"],
    ["Updates", "updates"],
    ["Other", "other"],
    ["Needs reply", "needs_reply"],
  ] as const) {
    await expectNoShift(page, `switch to ${label}`, async () => {
      await syntheticClick(tabLink(page, label));
      await expect(listOf(page, tab)).toBeVisible();
    });
    expect(await takeSkeletons(page), `${label} mounted a skeleton`).toBe(0);
  }
});

test("opening an HTML thread cold and warm does not shift", async ({
  page,
}) => {
  await page.goto("/inbox?tab=updates");
  await expect(listOf(page, "updates")).toBeVisible();
  const row = threadRow(page, "Your weekly PostHog digest");
  const release = await holdRequests(page, THREAD_DETAIL);
  await expectNoShift(
    page,
    "cold open",
    async () => {
      await syntheticClick(row.getByRole("link"));
      await expect(page.locator("article h1")).toHaveText(
        "Your weekly PostHog digest"
      );
      release();
      await expect(
        page.locator("[data-testid=email-frame]:not([data-measuring])")
      ).toBeVisible();
    },
    OPENS_TAB
  );
  await page.unroute(THREAD_DETAIL);
  await syntheticKey(page, "Escape");
  await expect(page.locator("article")).toHaveCount(0);
  await expectNoShift(
    page,
    "warm open",
    async () => {
      await syntheticClick(row.getByRole("link"));
      await expect(
        page.locator("[data-testid=email-frame]:not([data-measuring])")
      ).toBeVisible();
    },
    OPENS_TAB
  );
});

test("opening a long thread does not shift", async ({ page }) => {
  await page.goto("/inbox?tab=needs_reply");
  await expect(listOf(page, "needs_reply")).toBeVisible();
  await expectNoShift(
    page,
    "long thread open",
    async () => {
      await syntheticClick(
        threadRow(page, "Launch date and depot rollout").getByRole("link")
      );
      await expect(
        page.getByRole("button", { name: MORE_MESSAGES })
      ).toBeVisible();
    },
    OPENS_TAB
  );
});

test("expanding and collapsing messages does not shift after the click", async ({
  page,
}) => {
  await page.goto("/inbox?tab=needs_reply");
  await syntheticClick(
    threadRow(page, "Launch date and depot rollout").getByRole("link")
  );
  const fold = page.getByRole("button", { name: MORE_MESSAGES });
  await expect(fold).toBeVisible();
  await settle(page);
  await expectNoShift(page, "unfold", () => fold.click());
  const collapsed = page.locator("article button[data-message]").first();
  const id = await collapsed.getAttribute("data-message");
  await expectNoShift(page, "expand", () => collapsed.click());
  const section = page.locator(`section[data-message="${id}"]`);
  await expect(section).toBeVisible();
  await expectNoShift(page, "collapse", () =>
    section.locator("header button").click()
  );
  await expect(page.locator(`button[data-message="${id}"]`)).toBeVisible();
});

test("opening an email with proxied images does not shift", async ({
  page,
}) => {
  await serveRemoteImages(page);
  await page.goto("/inbox?tab=updates");
  await expect(threadRow(page, "Your weekly PostHog digest")).toBeVisible();
  await expectNoShift(
    page,
    "open with images",
    async () => {
      await syntheticClick(
        threadRow(page, "Your weekly PostHog digest").getByRole("link")
      );
      await expect
        .poll(() =>
          emailFrame(page)
            .locator("img[alt^='Hedgehogs']")
            .evaluate((image: HTMLImageElement) => image.naturalWidth)
        )
        .toBe(600);
    },
    OPENS_TAB
  );
});

test("a toast does not shift the page", async ({ page }) => {
  await page.goto("/inbox?tab=updates");
  await syntheticClick(
    threadRow(page, "Your weekly PostHog digest").getByRole("link")
  );
  await expect(page.locator("article h1")).toBeVisible();
  await page.route(THREAD_ACTION, (route) =>
    route.fulfill({ status: 500, body: "{}" })
  );
  await expectNoShift(page, "error toast", async () => {
    await page.evaluate(() =>
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "U",
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        })
      )
    );
    await expect(page.locator("[data-sonner-toast]")).toBeVisible();
  });
});

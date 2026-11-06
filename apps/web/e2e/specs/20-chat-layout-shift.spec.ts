import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  conversationHref,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import {
  expectNoShift,
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

const OPENS_TAB = { opensTab: true } as const;
const PENDING_PNG = readFileSync(
  new URL("../fixtures/remote.png", import.meta.url)
);
const PRIYA_DM = /^P Priya Raman/;
const CLOCK_TIME = /\d{1,2}:\d{2} [AP]M$/;
const VIEWS: readonly string[] = [
  "/chat",
  "/chat?tab=dms",
  "/chat?tab=mentions",
  "/chat?tab=threads",
  "/chat?view=threads",
  "/chat?view=drafts",
  "/chat?view=drafts&box=scheduled",
  "/chat?view=drafts&box=sent",
  "/chat?view=later",
  "/chat?view=later&later=archived",
  "/chat?view=later&later=completed",
  "/chat?view=huddles",
  "/chat?view=search&q=Northwind",
];
const NAV_ROWS = ["Threads", "Drafts & sent", /^Later/] as const;

const expectFirstLoadStill = async (
  page: Page,
  path: string,
  ready: Locator = chatSidebar(page)
) => {
  await page.goto(path);
  await expect(ready).toBeVisible();
  await page.waitForLoadState("networkidle");
  await settle(page);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `${path} shifted on first load:\n${shiftReport(shifts)}`
  ).toBe(0);
};

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test.beforeEach(async ({ page }) => {
  await recordShifts(page);
});

for (const path of VIEWS) {
  test(`first load of ${path} does not shift`, async ({ page }) => {
    await expectFirstLoadStill(page, path);
  });
}

test("sending in a DM moves nothing and shows its time unclipped", async ({
  page,
}) => {
  await openChat(page);
  await chatSidebar(page).getByRole("link", { name: PRIYA_DM }).click();
  const box = composer(page, "Message Priya Raman");
  const text = `Sidebar time ${Date.now()}`;
  await box.click();
  await page.keyboard.insertText(text);
  await settle(page);
  await takeShifts(page);
  const time = chatSidebar(page)
    .getByRole("link", { name: PRIYA_DM })
    .locator("[data-slot=sidebar-time]");
  const before = await time.boundingBox();
  await box.press("Enter");
  await expect(message(page, text)).toBeVisible();
  await expect(
    chatSidebar(page).getByRole("link", { name: PRIYA_DM })
  ).toHaveAccessibleName(CLOCK_TIME);
  await settle(page);
  expect(
    await time.boundingBox(),
    "timestamp keeps its reserved space"
  ).toEqual(before);
  const shifts = (await takeShifts(page)).filter(
    (shift) =>
      !(
        shift.sources.length > 0 &&
        shift.sources.every(
          (source) => source.inSidebarTime && source.previous === source.current
        )
      )
  );
  expect(
    layoutScore(shifts),
    `sending a DM shifted layout:\n${shiftReport(shifts)}`
  ).toBe(0);
  const clipped = await chatSidebar(page)
    .locator("a .tabular-nums")
    .evaluateAll((labels) =>
      labels
        .filter((label) => label.scrollWidth > label.clientWidth)
        .map((label) => label.textContent)
    );
  expect(clipped, "sidebar labels cut off").toEqual([]);
});

interface PendingFrame {
  readonly geometry: string;
  readonly loaded: boolean;
  readonly pending: boolean;
}

const watchSentRow = (page: Page, text: string) =>
  page.evaluate((text) => {
    const frames: PendingFrame[] = [];
    (window as { __frames?: PendingFrame[] }).__frames = frames;
    const tick = () => {
      const row = [...document.querySelectorAll("article")].find((article) =>
        article.textContent?.includes(text)
      );
      const image = row?.querySelector("img");
      if (row !== undefined) {
        const rect = row.getBoundingClientRect();
        const media = image?.parentElement?.getBoundingClientRect();
        frames.push({
          pending: row.hasAttribute("data-outbox"),
          loaded: image?.complete === true && image.naturalWidth > 0,
          geometry: [rect.height, media?.width, media?.height, media?.top]
            .map((value) => Math.round(value ?? -1))
            .join("x"),
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, text);

test("a pending image shows at once and lands without moving", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "eng").click();
  const box = composer(page, "Message #eng");
  await page.locator("input[type=file]").setInputFiles({
    name: "pending.png",
    mimeType: "image/png",
    buffer: PENDING_PNG,
  });
  await expect(page.locator("[data-ready]")).toBeVisible({ timeout: 20_000 });
  const text = `Pending image ${Date.now()}`;
  await box.click();
  await page.keyboard.insertText(text);
  await settle(page);
  await takeShifts(page);
  await watchSentRow(page, text);
  await box.press("Enter");
  await expect(message(page, text).locator("img")).toBeVisible();
  await expect(page.locator("[data-outbox]")).toHaveCount(0, {
    timeout: 20_000,
  });
  await settle(page);
  const frames = await page.evaluate(
    () => (window as { __frames?: PendingFrame[] }).__frames ?? []
  );
  const pending = frames.filter((frame) => frame.pending);
  expect(pending.length, "the message showed while pending").toBeGreaterThan(0);
  expect(
    pending.some((frame) => frame.loaded),
    "the image shows before Slack confirms it"
  ).toBe(true);
  expect(
    [...new Set(frames.map((frame) => frame.geometry))],
    "pending and landed rows share one geometry"
  ).toHaveLength(1);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `sending an image shifted layout:\n${shiftReport(shifts)}`
  ).toBe(0);
});

test("first load of a channel does not shift", async ({ page }) => {
  await openChat(page);
  await expectFirstLoadStill(page, await conversationHref(page, "design"));
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
});

test("first load of an open thread does not shift", async ({ page }) => {
  await openChat(page);
  const href = await conversationHref(page, "design");
  await page.goto(href);
  const thread = await message(page, "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .getAttribute("href");
  await expectFirstLoadStill(page, thread ?? "");
  await expect(
    page
      .getByRole("complementary")
      .getByText("Looks good. I'll wire the metrics into the dashboard today.")
  ).toBeVisible();
});

test("first load of channel details does not shift", async ({ page }) => {
  await openChat(page);
  const href = await conversationHref(page, "design");
  const details = page.getByRole("dialog", { name: "design" });
  await expectFirstLoadStill(page, `${href}&details=about`, details);
  await expect(details).toContainText(
    "Product, design reviews and the Northwind pilot"
  );
});

test("opening each chat view from the sidebar does not shift", async ({
  page,
}) => {
  await openChat(page);
  await expect(page.getByRole("main")).toContainText(
    "Harbor wants the export by Friday. Is that realistic?"
  );
  for (const name of NAV_ROWS) {
    await expectNoShift(
      page,
      `opening ${name}`,
      () => chatSidebar(page).getByRole("link", { name }).click(),
      OPENS_TAB
    );
  }
  await expectNoShift(
    page,
    "opening #design",
    () => sidebarLink(page, "design").click(),
    OPENS_TAB
  );
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
  await expectNoShift(page, "opening the thread", () =>
    message(page, "Northwind signed page is live")
      .getByRole("link", { name: "3 replies" })
      .click()
  );
  await expect(
    page
      .getByRole("complementary")
      .getByText("Copy on the hero needs one more pass, I'll send it over.")
  ).toBeVisible();
});

import { readFileSync } from "node:fs";
import type { SidebarPage } from "@avazal/schema/chat/api/read";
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
  threadPane,
} from "../chat";
import {
  expectNoShift,
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import { expectLoaded } from "../loaded";
import { boxesOf, startFrames, stopFrames } from "../transitions";

const OPENS_TAB = { opensTab: true } as const;
const PENDING_PNG = readFileSync(
  new URL("../fixtures/remote.png", import.meta.url)
);
const PRIYA_DM = /^P Priya Raman/;
const ONE_REPLY = /\b1 reply\b/;
const SEND_DELAY_MS = 1500;
const OPEN_IMAGE = /^Open lightbox-/;
const CLOCK_TIME = /\d{1,2}:\d{2} [AP]M$/;
const VIEWS: readonly string[] = [
  "/w/chat",
  "/w/chat?tab=dms",
  "/w/chat?tab=all",
  "/w/chat?view=drafts",
  "/w/chat?view=drafts&box=scheduled",
  "/w/chat?view=drafts&box=sent",
  "/w/chat?view=later",
  "/w/chat?view=later&later=archived",
  "/w/chat?view=later&later=completed",
  "/w/chat?view=huddles",
  "/w/chat?view=search&q=Northwind",
];
const NAV_ROWS = ["Drafts & sent", /^Later/] as const;

const expectFirstLoadStill = async (
  page: Page,
  path: string,
  ready: Locator = chatSidebar(page)
) => {
  await page.goto(path);
  await expectLoaded(page, ready);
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

const slowSends = (page: Page) =>
  page.route(
    (url) => url.pathname.endsWith("/messages"),
    async (route) => {
      if (route.request().method() === "POST") {
        await new Promise((resolve) => setTimeout(resolve, SEND_DELAY_MS));
      }
      await route.fallback();
    }
  );

const sendAndLand = async (page: Page, box: Locator, text: string) => {
  await box.click();
  await page.keyboard.insertText(text);
  await box.press("Enter");
  await expect(message(page, text)).toBeVisible();
  await expect(page.locator("[data-outbox]")).toHaveCount(0, {
    timeout: 20_000,
  });
};

test("a first reply shows its summary under the root at once", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "eng").click();
  const box = composer(page, "Message #eng");
  const root = `Summary root ${Date.now()}`;
  const below = `Summary below ${Date.now()}`;
  await sendAndLand(page, box, root);
  await sendAndLand(page, box, below);
  const rootRow = page.getByRole("article").filter({ hasText: root }).first();
  await rootRow.hover();
  await rootRow.getByRole("link", { name: "Reply to thread" }).click();
  const reply = composer(page, "Reply…");
  await expect(reply).toBeVisible();
  await slowSends(page);
  await settle(page);
  await takeShifts(page);
  await reply.click();
  await page.keyboard.insertText(`Summary reply ${Date.now()}`);
  await reply.press("Enter");
  const summary = rootRow.getByRole("link", { name: ONE_REPLY });
  await expect(summary).toBeVisible();
  await expect(threadPane(page).locator("[data-outbox]")).toHaveCount(1);
  const pending = await message(page, below).boundingBox();
  await expect(threadPane(page).locator("[data-outbox]")).toHaveCount(0, {
    timeout: 20_000,
  });
  await settle(page);
  await expect(summary).toBeVisible();
  expect(
    await message(page, below).boundingBox(),
    "the next message stays put when the reply lands"
  ).toEqual(pending);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `a first reply shifted the channel:\n${shiftReport(shifts)}`
  ).toBe(0);
});

const watchLightbox = (page: Page) =>
  page.evaluate(() => {
    const frames: boolean[] = [];
    (window as { __lightbox?: boolean[] }).__lightbox = frames;
    const tick = () => {
      frames.push(document.querySelector("[data-lightbox]") !== null);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

for (const count of [1, 2]) {
  test(`a lightbox opened on ${count} pending image${count === 1 ? "" : "s"} stays open when the send lands`, async ({
    page,
  }) => {
    await openChat(page);
    await sidebarLink(page, "eng").click();
    const box = composer(page, "Message #eng");
    await page.locator("input[type=file]").setInputFiles(
      Array.from({ length: count }, (_, index) => ({
        name: `lightbox-${index}.png`,
        mimeType: "image/png",
        buffer: PENDING_PNG,
      }))
    );
    await expect(page.locator("[data-ready]")).toBeVisible({
      timeout: 20_000,
    });
    const text = `Lightbox ${count} ${Date.now()}`;
    await box.click();
    await page.keyboard.insertText(text);
    await slowSends(page);
    await box.press("Enter");
    const pending = page.locator("[data-outbox]").filter({ hasText: text });
    await pending.getByRole("button", { name: OPEN_IMAGE }).last().focus();
    await page.keyboard.press("Enter");
    const lightbox = page.locator("[data-lightbox]");
    await expect(lightbox).toBeVisible();
    await watchLightbox(page);
    await expect(page.locator("[data-outbox]")).toHaveCount(0, {
      timeout: 20_000,
    });
    await settle(page);
    const frames = await page.evaluate(
      () => (window as { __lightbox?: boolean[] }).__lightbox ?? []
    );
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.every(Boolean), "the lightbox never closed").toBe(true);
    await expect(lightbox).toBeVisible();
    if (count > 1) {
      await expect(lightbox).toContainText(`${count} of ${count}`);
    }
    await page.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
  });
}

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
  await sidebarLink(page, "design").click();
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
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

test("sidebar rows stay in place while jumping through mentions and collapsed unreads", async ({
  page,
}) => {
  let eng = "";
  const read = new Set<string>();
  const names = ["general", "billing-approvals", "customers"];
  await page.route("**/v1/realtime/read", async (route) => {
    read.add(route.request().postDataJSON().conversationId);
    await route.continue();
  });
  await page.route("**/v1/chat/sidebar?*", async (route) => {
    const response = await route.fetch();
    const body: SidebarPage = await response.json();
    const ids = (wanted: string[]) =>
      body.rows
        .filter(({ conversation }) => wanted.includes(conversation.name ?? ""))
        .map(({ conversation }) => conversation.id);
    eng = ids(["eng"])[0] ?? "";
    const rows = body.rows.map((row) => {
      const { name, id } = row.conversation;
      const unread = Number(names.includes(name ?? "") && !read.has(id));
      return {
        ...row,
        muted: false,
        unread,
        mentions: name === "general" ? unread : 0,
      };
    });
    const sections = [
      {
        id: "chss_stars",
        type: "stars",
        collapsed: false,
        conversationIds: ids(["design", "general"]),
      },
      {
        id: "chss_external",
        type: "slack_connect",
        collapsed: true,
        conversationIds: ids(["eng", "customers", "billing-approvals"]),
      },
    ].map((section) => ({ ...section, name: null, emoji: null }));
    await route.fulfill({
      response,
      json: {
        ...body,
        rows,
        sections,
        slackSidebar: { filter: "all", hideMuted: false, boostMentions: true },
      },
    });
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await openChat(page);
  const url = new URL(page.url());
  url.searchParams.set("conversation", eng);
  await page.goto(url.href);
  await expect(composer(page, "Message #eng")).toBeVisible();
  const sidebar = chatSidebar(page);
  const tracked = await Promise.all(
    [...names, "design", "eng"].map(async (name) => {
      const href = await sidebar
        .getByRole("link", { name: new RegExp(`^${name}\\b`) })
        .getAttribute("href");
      return {
        key: name,
        selector: `[data-design=chat-sidebar] a[href="${href}"]`,
      };
    })
  );
  await settle(page);
  const before = await boxesOf(page, tracked);
  expect(Object.keys(before)).toHaveLength(tracked.length);
  await sidebar.screenshot({
    path: test.info().outputPath("sidebar-before.png"),
  });
  for (const step of names.keys()) {
    const next = await sidebar.locator("a[data-newest]").getAttribute("href");
    await takeShifts(page);
    await startFrames(page, tracked);
    await page.keyboard.press("ControlOrMeta+j");
    await expect(page).toHaveURL(next ?? "");
    await settle(page);
    const shifts = (await takeShifts(page)).filter((shift) =>
      shift.sources.some((source) => source.inChatSidebar)
    );
    expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
    const frames = await stopFrames(page);
    await sidebar.screenshot({
      path: test.info().outputPath(`sidebar-${step}.png`),
    });
    expect(await boxesOf(page, tracked)).toEqual(before);
    expect(frames.length).toBeGreaterThan(0);
    for (const frame of frames) {
      expect(frame).toEqual(frames[0]);
    }
  }
  await expect(sidebar.locator("a[data-newest]")).toHaveCount(0);
  await sidebarLink(page, "design").click();
  await expect(sidebarLink(page, "eng")).toHaveCount(0);
});

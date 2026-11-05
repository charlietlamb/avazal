import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  prepareChat,
  threadPane,
} from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import {
  channelScroller,
  distanceFromBottom,
  expectLandedAtBottom,
  scrollAboveBottom,
  scrollToEnd,
  scrollTopOf,
  scrollToTop,
  traceScroll,
} from "../stream-scroll";

const GENERAL = /^general\b/;
const CHANNEL_BOX = "Message #general";
const THREAD_BOX = "Reply…";
const HISTORY = 40;
const REPLIES = 30;
const ROOT = "Scroll thread root for the send-to-bottom checks";
const STAMP = Date.now();
const BACKDATE_S = Math.floor(STAMP / 1000) - 3600;
const QUIET_MS = 1500;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

let workspaceId = "";

const historyLine = (index: number) =>
  `Scroll history line ${index} about the Harbor export rollout`;

const tsAt = (offset: number) => `${BACKDATE_S + offset}.000100`;

const seedHistory = async () => {
  const root = tsAt(0);
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text: ROOT,
    ts: root,
  });
  for (let index = 0; index < REPLIES; index++) {
    await slackControl("/post", {
      channel: SLACK.general,
      user: SLACK.bob,
      text: `Scroll thread reply ${index} with the pricing notes`,
      threadTs: root,
      ts: tsAt(1 + index),
    });
  }
  for (let index = 0; index < HISTORY; index++) {
    await slackControl("/post", {
      channel: SLACK.general,
      user: SLACK.bob,
      text: historyLine(index),
      ts: tsAt(1 + REPLIES + index),
    });
  }
};

const openGeneral = async (page: Page) => {
  await page.goto(`/chat?workspace=${workspaceId}`);
  const general = chatSidebar(page).getByRole("link", { name: GENERAL });
  await expect(general).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await general.click();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  await expect(message(page, historyLine(HISTORY - 1))).toBeAttached({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(page.locator("[data-new-line]")).toHaveCount(0, {
    timeout: SYNC_TIMEOUT_MS,
  });
  return composer(page, CHANNEL_BOX);
};

const frameOf = (page: Page, name: string) =>
  page.locator("[data-composer]").filter({ has: composer(page, name) });

const send = async (page: Page, name: string, text: string) => {
  const box = composer(page, name);
  await box.click();
  await page.keyboard.insertText(text);
  await box.press("Enter");
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await seedHistory();
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  await page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
    data: { mode: "all" },
  });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("sending from just above the bottom lands the message above the composer", async ({
  page,
}) => {
  await openGeneral(page);
  const scroller = channelScroller(page);
  for (const gap of [60, 160, 320]) {
    await scrollAboveBottom(scroller, gap);
    await traceScroll(scroller);
    const text = `Near bottom send ${gap} ${STAMP}`;
    await send(page, CHANNEL_BOX, text);
    await expectLandedAtBottom({
      composer: frameOf(page, CHANNEL_BOX),
      row: message(page, text),
      scroller,
    });
  }
});

test("sending from far up in history jumps to the latest", async ({ page }) => {
  await openGeneral(page);
  const scroller = channelScroller(page);
  await scrollToTop(scroller);
  await traceScroll(scroller);
  const text = `Far up send ${STAMP}`;
  await send(page, CHANNEL_BOX, text);
  await expectLandedAtBottom({
    composer: frameOf(page, CHANNEL_BOX),
    row: message(page, text),
    scroller,
  });
});

test("a long message lands at the bottom while the composer shrinks back", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const scroller = channelScroller(page);
  await box.click();
  const lines = Array.from(
    { length: 6 },
    (_, index) => `Long line ${index} ${STAMP}`
  );
  for (const line of lines) {
    await page.keyboard.insertText(line);
    await page.keyboard.press("Shift+Enter");
  }
  await scrollAboveBottom(scroller, 140);
  await traceScroll(scroller);
  await box.press("Enter");
  await expectLandedAtBottom({
    composer: frameOf(page, CHANNEL_BOX),
    row: message(page, lines.at(-1) ?? ""),
    scroller,
  });
});

test("an image sent from just above the bottom stays at the bottom as it loads", async ({
  page,
}) => {
  await openGeneral(page);
  const scroller = channelScroller(page);
  const name = `scroll-${STAMP}.png`;
  const path = join(mkdtempSync(join(tmpdir(), "send-scroll-")), name);
  writeFileSync(path, PNG);
  await frameOf(page, CHANNEL_BOX)
    .locator("input[type=file]")
    .setInputFiles(path);
  await expect(page.getByText(name).first()).toBeVisible();
  await scrollAboveBottom(scroller, 120);
  await traceScroll(scroller);
  const text = `Image send ${STAMP}`;
  await send(page, CHANNEL_BOX, text);
  await expectLandedAtBottom({
    composer: frameOf(page, CHANNEL_BOX),
    row: message(page, text),
    scroller,
  });
});

test("a reaction arriving on your last message keeps you at the bottom", async ({
  page,
}) => {
  await openGeneral(page);
  const scroller = channelScroller(page);
  const text = `Reaction target ${STAMP}`;
  await traceScroll(scroller);
  await send(page, CHANNEL_BOX, text);
  const row = message(page, text);
  await expect(row).toBeInViewport();
  await row.hover();
  await row.getByRole("button", { name: "Add reaction" }).click();
  await page.getByRole("textbox", { name: "Search emoji" }).fill("tada");
  await page.getByRole("button", { name: ":tada:" }).first().click();
  await expect(row.getByRole("button", { name: "🎉 1" })).toBeVisible();
  await expectLandedAtBottom({
    composer: frameOf(page, CHANNEL_BOX),
    row,
    scroller,
  });
});

test("a message from someone else does not move you while you read history", async ({
  page,
}) => {
  await openGeneral(page);
  const scroller = channelScroller(page);
  await scrollAboveBottom(scroller, 400);
  const before = await scrollTopOf(scroller);
  const text = `Incoming while reading ${STAMP}`;
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text,
  });
  await expect(message(page, text)).toBeAttached({ timeout: SYNC_TIMEOUT_MS });
  await page.waitForTimeout(QUIET_MS);
  expect(await scrollTopOf(scroller)).toBe(before);
  await expect(message(page, text)).not.toBeInViewport();
});

test("a message from someone else follows you when you are at the bottom", async ({
  page,
}) => {
  await openGeneral(page);
  const scroller = channelScroller(page);
  await scrollToEnd(scroller);
  await traceScroll(scroller);
  const text = `Incoming at bottom ${STAMP}`;
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text,
  });
  await expect(message(page, text)).toBeAttached({ timeout: SYNC_TIMEOUT_MS });
  await expectLandedAtBottom({
    composer: frameOf(page, CHANNEL_BOX),
    row: message(page, text),
    scroller,
  });
  expect(await distanceFromBottom(scroller)).toBeLessThanOrEqual(2);
});

test("a thread reply sent from just above the bottom lands above the thread composer", async ({
  page,
}) => {
  await openGeneral(page);
  const channel = channelScroller(page);
  await expect(async () => {
    await scrollToTop(channel);
    await expect(message(page, ROOT)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await message(page, ROOT).getByRole("link", { name: "30 replies" }).click();
  const pane = threadPane(page);
  await expect(
    message(pane, `Scroll thread reply ${REPLIES - 1} with the pricing notes`)
  ).toBeVisible();
  const scroller = pane.locator(".overflow-y-auto").first();
  await scrollAboveBottom(scroller, 150);
  await traceScroll(scroller);
  const text = `Thread send ${STAMP}`;
  await send(page, THREAD_BOX, text);
  await expectLandedAtBottom({
    composer: frameOf(page, THREAD_BOX),
    row: message(pane, text),
    scroller,
  });
});

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
import {
  layoutScore,
  recordShifts,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);
const TINY =
  "AwAbADCAcVaqrVqueQ8Z9n5/oWu1Yp4NbXasWujBfa+X6ikWqtVVqzzXRIWM+z8/0KVWqq1arz5FYz7Pz/Qtdqxl+9Wz2rF710YL7Xy/UUi5xViqtWq3kicWrW+Z/9k=";
const NAME = "slow-preview.png";
const FAILED = "failed-preview.png";
const GENERAL = /^general\b/;
const BOX = { width: 420, height: 236 };
const FAILURE_MS = 45_000;

let workspaceId = "";
const fileIds = new Map<string, string>();

const share = (name: string, path: string) =>
  slackControl<{ readonly fileId: string }>("/media", {
    channel: SLACK.general,
    user: SLACK.bob,
    name,
    mimeType: "image/png",
    path,
    width: 1600,
    height: 900,
    thumb: { kind: "image", path, width: 480, height: 270 },
    tiny: TINY,
  });

const openGeneral = async (page: Page) => {
  await page.goto(`/w/chat?workspace=${workspaceId}`);
  const general = chatSidebar(page).getByRole("link", { name: GENERAL });
  await expect(general).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await general.click();
};

const filesOf = (name: string) =>
  `**/files/${encodeURIComponent(fileIds.get(name) ?? "")}?*`;

const frameOf = (page: Page, name: string) =>
  page
    .locator("div")
    .filter({ has: page.getByRole("button", { name: `Open ${name}` }) })
    .last();

const box = async (target: Locator) => {
  const rect = await target.boundingBox();
  return rect === null
    ? null
    : {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        x: Math.round(rect.x),
        y: Math.round(rect.y),
      };
};

const paintedPreview = (frame: Locator) =>
  frame
    .locator("img[data-image-preview]")
    .evaluate(
      (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
    );

const imageState = (frame: Locator, name: string) =>
  frame.locator(`img[alt="${name}"]`).evaluate((image: HTMLImageElement) => ({
    painted: image.complete && image.naturalWidth > 0,
    opacity: getComputedStyle(image).opacity,
  }));

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 150_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  const path = join(mkdtempSync(join(tmpdir(), "slack-preview-")), "px.png");
  writeFileSync(path, PIXEL);
  for (const name of [FAILED, NAME]) {
    fileIds.set(name, (await share(name, path)).fileId);
  }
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

test("a slow Slack image shows its blurred preview in the final box, then fades to the image without moving", async ({
  page,
}) => {
  const gate = Promise.withResolvers<void>();
  await page.route(filesOf(NAME), async (route) => {
    await gate.promise;
    await route.continue();
  });
  await recordShifts(page);
  await openGeneral(page);
  const frame = frameOf(page, NAME);
  await expect(frame.locator("img[data-image-preview]")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect.poll(() => paintedPreview(frame)).toBe(true);
  expect(await imageState(frame, NAME)).toEqual({
    painted: false,
    opacity: "0",
  });
  const before = await box(frame);
  expect(before).toMatchObject(BOX);
  await takeShifts(page);
  gate.resolve();
  await expect
    .poll(() => imageState(frame, NAME))
    .toEqual({ painted: true, opacity: "1" });
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `the image arriving shifted layout:\n${shiftReport(shifts)}`
  ).toBe(0);
  expect(await box(frame)).toEqual(before);
  expect(await box(frame.locator(`img[alt="${NAME}"]`))).toEqual(before);
});

test("a Slack image that never loads drops its preview for the unavailable card in the same box", async ({
  page,
}) => {
  await page.route(filesOf(FAILED), (route) => route.abort());
  await openGeneral(page);
  const card = page.locator("[data-image-unavailable]", { hasText: FAILED });
  await expect(card).toBeVisible({ timeout: FAILURE_MS });
  const frame = page.locator("div").filter({ has: card }).last();
  expect(await box(frame)).toMatchObject(BOX);
  await expect(frame.locator("img[data-image-preview]")).toHaveCount(0);
});

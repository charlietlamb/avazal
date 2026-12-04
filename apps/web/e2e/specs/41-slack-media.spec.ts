import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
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
const RECOVERY_MS = 45_000;
const GENERAL = /^general\b/;

let workspaceId = "";
let pixelPath = "";
const NAMES = ["brief-outage.png", "long-outage.png", "expired-url.png"];
const fileIds = new Map<string, string>();

const share = (name: string) =>
  slackControl<{ readonly fileId: string }>("/media", {
    channel: SLACK.general,
    user: SLACK.bob,
    name,
    mimeType: "image/png",
    path: pixelPath,
    width: 400,
    height: 300,
    thumb: { kind: "image", path: pixelPath, width: 400, height: 300 },
  });

const cdn = (faults: Record<string, unknown>) =>
  slackControl("/cdn-faults", faults);

const painted = (page: Page, name: string) =>
  page
    .locator(`img[alt="${name}"]`)
    .evaluate(
      (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
    )
    .catch(() => false);

const cardsFor = (page: Page, name: string) =>
  page.locator("[data-image-unavailable]", { hasText: name });

const openGeneral = async (page: Page) => {
  await page.goto(`/w/chat?workspace=${workspaceId}&tab=all`);
  const general = chatSidebar(page).getByRole("link", { name: GENERAL });
  await expect(general).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await general.click();
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 150_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  pixelPath = join(mkdtempSync(join(tmpdir(), "slack-media-")), "pixel.png");
  writeFileSync(pixelPath, PIXEL);
  for (const name of NAMES) {
    fileIds.set(name, (await share(name)).fileId);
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

test.afterEach(async () => {
  if (SLACK_CONTROL !== undefined) {
    await cdn({});
  }
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("an image whose Slack CDN fails briefly loads without ever showing the unavailable card", async ({
  page,
}) => {
  const name = "brief-outage.png";
  await cdn({ failRate: 1 });
  await openGeneral(page);
  await expect(page.locator(`img[alt="${name}"]`)).toBeAttached({
    timeout: SYNC_TIMEOUT_MS,
  });
  await cdn({});
  await expect
    .poll(() => painted(page, name), { timeout: RECOVERY_MS })
    .toBe(true);
  await expect(cardsFor(page, name)).toHaveCount(0);
});

test("a long Slack outage shows the card, then the image returns by itself once Slack recovers", async ({
  page,
}) => {
  const name = "long-outage.png";
  await cdn({ failRate: 1 });
  await openGeneral(page);
  await expect(cardsFor(page, name)).toBeVisible({ timeout: RECOVERY_MS });
  await cdn({});
  await expect
    .poll(() => painted(page, name), { timeout: RECOVERY_MS })
    .toBe(true);
  await expect(cardsFor(page, name)).toHaveCount(0);
});

test("an image whose stored Slack URL expired loads from a fresh lookup", async ({
  page,
}) => {
  const name = "expired-url.png";
  await slackControl("/expire-file", { fileId: fileIds.get(name) });
  await openGeneral(page);
  await expect
    .poll(() => painted(page, name), { timeout: RECOVERY_MS })
    .toBe(true);
  await expect(cardsFor(page, name)).toHaveCount(0);
});

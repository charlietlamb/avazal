import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const CHANNEL = "load-10k";
const NEWEST = "Bulk message 9999 about the Harbor export and pricing";
const STEPS = 5;
const STEP_PX = 4;
const STEP_MS = 16;
const GROW_PX = 30;
const SETTLE_MS = 400;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  execFileSync("bun", ["run", SEED_SCRIPT, "load"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
});

const readThrough = async (page: Page, name: string) => {
  const href = await sidebarLink(page, name).getAttribute("href");
  const conversationId = new URL(href ?? "/", page.url()).searchParams.get(
    "conversation"
  );
  const response = await page.request.get(
    `/v1/chat/conversations/${conversationId}/messages`
  );
  const { messages }: { messages: readonly { id: string }[] } =
    await response.json();
  const [newest] = messages
    .map((entry) => entry.id)
    .sort((a, b) => Number(b) - Number(a));
  const read = await page.request.post("/v1/realtime/read", {
    data: { conversationId, messageId: newest },
  });
  expect(read.ok(), "the seeded backlog is marked read").toBe(true);
};

const bottomGap = (scroller: Locator) =>
  scroller.evaluate((element) =>
    Math.round(element.scrollHeight - element.scrollTop - element.clientHeight)
  );

/* A trackpad moves a few pixels a frame, so a reader leaving the bottom spends several frames inside its margin; a row resizing then used to pin them back down, frame after frame. */
test("a row resizing while the reader scrolls up from the bottom leaves them where they are", async ({
  page,
}) => {
  await openChat(page);
  await readThrough(page, CHANNEL);
  await page.reload();
  await sidebarLink(page, CHANNEL).click();
  await expect(message(page, NEWEST)).toBeInViewport();
  const scroller = page.locator(".overflow-y-auto:has([data-index])").first();
  await scroller.hover();
  for (let step = 0; step < STEPS; step += 1) {
    await page.mouse.wheel(0, -STEP_PX);
    await page.waitForTimeout(STEP_MS);
  }
  await expect.poll(() => bottomGap(scroller)).toBe(STEPS * STEP_PX);
  await scroller
    .locator("[data-index]")
    .last()
    .evaluate((row: HTMLElement, grow) => {
      row.style.paddingBottom = `${grow}px`;
    }, GROW_PX);
  await page.waitForTimeout(SETTLE_MS);
  expect(await bottomGap(scroller), "still where the reader scrolled").toBe(
    STEPS * STEP_PX + GROW_PX
  );
});

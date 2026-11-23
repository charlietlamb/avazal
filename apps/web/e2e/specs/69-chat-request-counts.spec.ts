import { expect, type Page, type Request, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  openChat,
  prepareChat,
} from "../chat";

const GENERAL = /^general\b/;
const DESIGN = /^design\b/;
const SENT = "Request count send probe";
const SETTLE_MS = 6500;
const HOLD_MS = 2000;

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => prepareChat(browser));

const countReads = async (page: Page, action: () => Promise<unknown>) => {
  const counts = { messages: 0, sidebar: 0, aborted: 0 };
  const tracked = new Set<Request>();
  const note = (request: Request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" || !path.startsWith("/v1/chat/")) {
      return;
    }
    if (path.endsWith("/messages")) {
      counts.messages++;
      tracked.add(request);
    }
    if (path.endsWith("/sidebar")) {
      counts.sidebar++;
      tracked.add(request);
    }
  };
  const failed = (request: Request) => {
    if (tracked.has(request)) {
      counts.aborted++;
    }
  };
  page.on("request", note);
  page.on("requestfailed", failed);
  try {
    await action();
    await page.waitForTimeout(SETTLE_MS);
    return counts;
  } finally {
    page.off("request", note);
    page.off("requestfailed", failed);
  }
};

test("switching and sending reconcile reads without cancelling and restarting them", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openChat(page);
  await chatSidebar(page).getByRole("link", { name: GENERAL }).click();
  await expect(composer(page, "Message #general")).toBeVisible();
  await chatSidebar(page).getByRole("link", { name: DESIGN }).click();
  await expect(composer(page, "Message #design")).toBeVisible();
  await page.waitForTimeout(SETTLE_MS);
  await page.route("**/v1/chat/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, HOLD_MS));
    await route.fallback().catch(() => undefined);
  });
  const switched = await countReads(page, () =>
    chatSidebar(page).getByRole("link", { name: GENERAL }).click()
  );
  await expect(composer(page, "Message #general")).toBeVisible();
  const sent = await countReads(page, async () => {
    await composer(page, "Message #general").fill(SENT);
    await page.keyboard.press("Enter");
    await expect(message(page, SENT)).toBeVisible();
  });
  console.log(JSON.stringify({ switched, sent }));
  expect(switched.aborted).toBe(0);
  expect(sent.aborted).toBe(0);
  expect(switched.messages).toBeLessThanOrEqual(2);
  expect(sent.sidebar).toBeLessThanOrEqual(2);
});

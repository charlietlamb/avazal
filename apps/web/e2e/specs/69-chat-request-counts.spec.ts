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
const HANDS = /^🙌 \d+$/;
const SETTLE_MS = 6500;
const HOLD_MS = 2000;

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => prepareChat(browser));

const countReads = async (page: Page, action: () => Promise<unknown>) => {
  const counts = { messages: 0, sidebar: 0, aborted: 0 };
  const tracked = new Set<Request>();
  const pending = new Set<Request>();
  let lastActivity = Date.now();
  const note = (request: Request) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/v1/chat/")) {
      return;
    }
    if (request.method() !== "GET") {
      pending.add(request);
      lastActivity = Date.now();
      return;
    }
    const kind = path.endsWith("/messages") ? "messages" : "sidebar";
    if (kind === "sidebar" && !path.endsWith("/sidebar")) {
      return;
    }
    counts[kind]++;
    tracked.add(request);
    pending.add(request);
    lastActivity = Date.now();
  };
  const finished = (request: Request) => {
    if (pending.delete(request)) {
      lastActivity = Date.now();
    }
  };
  const failed = (request: Request) => {
    finished(request);
    if (tracked.has(request)) {
      counts.aborted++;
    }
  };
  page.on("request", note);
  page.on("requestfailed", failed);
  page.on("requestfinished", finished);
  try {
    await action();
    await expect
      .poll(() => pending.size === 0 && Date.now() - lastActivity > HOLD_MS, {
        timeout: 20_000,
      })
      .toBe(true);
    return counts;
  } finally {
    page.off("request", note);
    page.off("requestfailed", failed);
    page.off("requestfinished", finished);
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
  const reacted = await countReads(page, () =>
    message(page, "Call notes attached")
      .getByRole("button", { name: HANDS })
      .click()
  );
  const switched = await countReads(page, () =>
    chatSidebar(page).getByRole("link", { name: GENERAL }).click()
  );
  await expect(composer(page, "Message #general")).toBeVisible();
  const sent = await countReads(page, async () => {
    await composer(page, "Message #general").fill(SENT);
    await page.keyboard.press("Enter");
    await expect(message(page, SENT)).toBeVisible();
  });
  console.log(JSON.stringify({ reacted, switched, sent }));
  expect(reacted.aborted).toBe(0);
  expect(reacted.messages).toBeGreaterThan(0);
  expect(reacted.messages).toBeLessThanOrEqual(2);
  expect(reacted.sidebar).toBeLessThanOrEqual(2);
  expect(switched.aborted).toBe(0);
  expect(sent.aborted).toBe(0);
  expect(switched.messages).toBeLessThanOrEqual(2);
  expect(switched.sidebar).toBeLessThanOrEqual(2);
  expect(sent.messages).toBeGreaterThan(0);
  expect(sent.messages).toBeLessThanOrEqual(2);
  expect(sent.sidebar).toBeGreaterThan(0);
  expect(sent.sidebar).toBeLessThanOrEqual(2);
});

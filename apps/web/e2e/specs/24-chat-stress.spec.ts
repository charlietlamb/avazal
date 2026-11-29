import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import { expectRowsPainted } from "../paint";

const BULK_TAB = /^bulk-/;
const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const ALL_TABS = /^All tabs,/;
const TABS = 50;
const KEPT_TABS = 10;
const NEWEST = "Bulk message 1999 about the Harbor export and pricing";
const SWITCH_BUDGET_MS = 1000;
const HEAP_GROWTH_MB = 60;
const STORM_TOGGLES = 20;
const ARRIVAL_MS = 30_000;
const STAMP = Date.now();
const OFFLINE_NOISE =
  /Failed to load resource|ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|WebSocket/;

test.use({ deviceScaleFactor: 2, storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  await prepareChat(browser);
  execFileSync("bun", ["run", SEED_SCRIPT, "bulk"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
});

const heapMb = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  await session.send("HeapProfiler.collectGarbage");
  const { usedSize } = await session.send("Runtime.getHeapUsage");
  await session.detach();
  return usedSize / 1024 / 1024;
};

const conversationOf = (page: Page) =>
  new URL(page.url()).searchParams.get("conversation");

const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (entry) => {
    if (entry.type() === "error" && !OFFLINE_NOISE.test(entry.text())) {
      errors.push(entry.text());
    }
  });
  return errors;
};

test("fifty open tabs switch fast, paint and do not leak", async ({
  page,
}, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await openChat(page);
  const baseline = await heapMb(page);
  for (let number = 1; number <= TABS; number += 1) {
    await sidebarLink(page, `bulk-${number}`).click();
    await expect(message(page, NEWEST)).toBeVisible();
  }
  const opened = await heapMb(page);
  await page.getByRole("button", { name: ALL_TABS }).click();
  const tabs = await page
    .getByRole("menuitem")
    .filter({ hasText: BULK_TAB })
    .allTextContents();
  await page.keyboard.press("Escape");
  const visited = new Set<string>();
  const switches: number[] = [];
  for (const [index, tab] of [...tabs, ...tabs].entries()) {
    await page.getByRole("button", { name: ALL_TABS }).click();
    await page.getByRole("textbox", { name: "Find a tab" }).fill(tab.trim());
    const target = page.getByRole("menuitem").filter({ hasText: tab }).first();
    const started = Date.now();
    await target.click();
    await expect(message(page, NEWEST)).toBeVisible();
    switches.push(Date.now() - started);
    visited.add(conversationOf(page) ?? "");
    if (index % 10 === 0) {
      await expectRowsPainted(page);
    }
  }
  const settled = await heapMb(page);
  const slowest = Math.max(...switches);
  info.annotations.push({
    type: "tabs",
    description: `visited ${visited.size}, switch max ${slowest}ms, heap ${baseline.toFixed(1)} -> ${opened.toFixed(1)} -> ${settled.toFixed(1)}MB`,
  });
  expect(
    visited.size,
    "distinct tabs reached from the strip and overflow menu"
  ).toBeGreaterThanOrEqual(KEPT_TABS);
  expect(slowest, "slowest tab switch").toBeLessThan(SWITCH_BUDGET_MS);
  expect(settled - opened, "heap growth while cycling tabs").toBeLessThan(
    HEAP_GROWTH_MB
  );
  expect(errors, "console errors").toEqual([]);
});

test("a reconnect storm loses and duplicates nothing", async ({
  browser,
  page,
}) => {
  test.setTimeout(300_000);
  const errors = errorsOf(page);
  await openChat(page);
  await sidebarLink(page, "general").click();
  const url = page.url();
  const peerContext = await browser.newContext({ storageState: CHAT_STATE });
  const peer = await peerContext.newPage();
  await peer.goto(url);
  const box = composer(peer, "Message #general");
  const sent: string[] = [];
  for (let toggle = 0; toggle < STORM_TOGGLES; toggle += 1) {
    await page.context().setOffline(toggle % 2 === 0);
    const text = `storm-${STAMP}-${toggle}-end`;
    await box.click();
    await peer.keyboard.insertText(text);
    await box.press("Enter");
    await expect(message(peer, text)).toBeVisible();
    sent.push(text);
    await page.waitForTimeout(100 + ((toggle * 137) % 400));
  }
  await page.context().setOffline(false);
  const stream = page.locator("section .overflow-y-auto").first();
  for (const text of sent) {
    await expect(
      stream.getByRole("article").filter({ hasText: text }),
      `${text} arrives exactly once after the storm`
    ).toHaveCount(1, { timeout: ARRIVAL_MS });
  }
  await expectRowsPainted(page);
  expect(errors, "console errors").toEqual([]);
  await peerContext.close();
});

test("messages sent while away on another view are there on return and keep arriving live", async ({
  browser,
  page,
}) => {
  const errors = errorsOf(page);
  await openChat(page);
  await sidebarLink(page, "general").click();
  const peerContext = await browser.newContext({ storageState: CHAT_STATE });
  const peer = await peerContext.newPage();
  await peer.goto(page.url());
  const box = composer(peer, "Message #general");
  const send = async (text: string) => {
    await box.click();
    await peer.keyboard.insertText(text);
    await box.press("Enter");
    await expect(message(peer, text)).toBeVisible();
  };
  const rail = (label: string) =>
    page
      .getByRole("navigation", { name: "Apps" })
      .getByRole("link", { name: label })
      .click();
  const away = `away-${STAMP}-end`;
  const back = `back-${STAMP}-end`;
  await rail("Files");
  await send(away);
  await rail("Home");
  await sidebarLink(page, "general").click();
  await expect(message(page, away)).toBeVisible({ timeout: ARRIVAL_MS });
  await send(back);
  await expect(message(page, back)).toBeVisible({ timeout: ARRIVAL_MS });
  expect(errors, "console errors").toEqual([]);
  await peerContext.close();
});

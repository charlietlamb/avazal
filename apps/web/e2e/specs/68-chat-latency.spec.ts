import { expect, type Page, test } from "@playwright/test";
import { BUSY, observe, type Target } from "../../scripts/perf/probe";
import { CHAT_STATE, composer, message, openChat, prepareChat } from "../chat";
import { settle } from "../layout-shift";
import { recordRenders, takeRenders, totalRenders } from "../render-probe";

const API_HOLD_MS = 2000;
const PAINT_BUDGET_MS = 100;
const STEP_MS = 10_000;
const PRODUCTION = process.env.E2E_WEB_MODE === "production";
const CHAT_API = "**/v1/chat/**";
const THREAD = "[aria-label=Thread]";
const DESIGN_ROOT = "Northwind signed page is live";
const NOTES = "Call notes attached";
const GENERAL = "Message #general";
const SENT = "Latency send probe";
const EDIT_SEED = "Latency edit seed";
const EDITED = "Latency edited probe";
const DELETE_SEED = "Latency delete probe";
const GENERAL_ROW = /^general\b/;
const DESIGN_ROW = /^design\b/;
const REPLIES = /\d+ replies/;
const HANDS = /^🙌 \d+$/;

interface Step {
  readonly act: (page: Page) => Promise<unknown>;
  readonly action: string;
  readonly prepare?: (page: Page) => Promise<unknown>;
  readonly target: Target;
}

test.use({
  storageState: CHAT_STATE,
  viewport: { width: 1440, height: 900 },
  actionTimeout: STEP_MS,
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(observe);
  await recordRenders(page);
});

const holdChatApi = (page: Page) =>
  page.route(CHAT_API, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, API_HOLD_MS));
    await route.fallback().catch(() => undefined);
  });

const sendAndSettle = async (page: Page, text: string) => {
  await composer(page, GENERAL).click();
  await page.keyboard.insertText(text);
  await page.keyboard.press("Enter");
  await expect(message(page, text)).toBeVisible({ timeout: STEP_MS });
};

const openMessageMenu = async (page: Page, text: string, item: string) => {
  const sent = message(page, text);
  await sent.hover();
  await sent.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: item }).click();
};

const measure = async (page: Page, { act, action, prepare, target }: Step) => {
  await prepare?.(page);
  await settle(page);
  await page.evaluate(({ target, busy }) => window.__perfArm(target, busy), {
    target,
    busy: BUSY,
  });
  await takeRenders(page);
  const requests: string[] = [];
  const note = (request: import("@playwright/test").Request) => {
    if (request.method() === "GET" && request.url().includes("/v1/chat/")) {
      requests.push(new URL(request.url()).pathname);
    }
  };
  page.on("request", note);
  await act(page);
  await page.waitForFunction(() => window.__perfRun?.paintAt != null, null, {
    timeout: STEP_MS,
  });
  const run = await page.evaluate(() => {
    window.__perfStop();
    return window.__perfRun;
  });
  const ms = Math.round((run?.paintAt ?? 0) - (run?.inputAt ?? 0));
  const renders = totalRenders(await takeRenders(page));
  console.log(`${action}: ${ms}ms, ${renders} renders`);
  await page.waitForTimeout(3500);
  page.off("request", note);
  console.log(`${action} requests: ${JSON.stringify(requests)}`);
  if (PRODUCTION) {
    expect.soft(ms, `${action} input→paint`).toBeLessThan(PAINT_BUDGET_MS);
  }
};

test("chat actions paint before the network answers", async ({ page }) => {
  test.setTimeout(STEP_MS * 20);
  await openChat(page, "/chat?tab=all");
  await page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: GENERAL_ROW })
    .click();
  await sendAndSettle(page, EDIT_SEED);
  await sendAndSettle(page, DELETE_SEED);
  await page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: DESIGN_ROW })
    .click();
  await expect(message(page, DESIGN_ROOT)).toBeVisible({ timeout: STEP_MS });
  await settle(page);
  await holdChatApi(page);
  const steps: readonly Step[] = [
    {
      action: "open thread",
      act: (page) =>
        message(page, DESIGN_ROOT).getByRole("link", { name: REPLIES }).click(),
      target: { selector: `${THREAD} article`, text: DESIGN_ROOT },
    },
    {
      action: "close thread",
      act: (page) =>
        page.locator(`${THREAD} [aria-label^=Close]`).first().click(),
      target: { absent: true, selector: THREAD },
    },
    {
      action: "add reaction",
      act: (page) =>
        message(page, NOTES).getByRole("button", { name: HANDS }).click(),
      target: { selector: "article button[aria-pressed=true]", text: "🙌" },
    },
    {
      action: "emoji menu",
      act: (page) => page.getByRole("button", { name: "Emoji" }).click(),
      target: { selector: "[aria-label='Emoji results'] [aria-label^=':']" },
    },
    {
      action: "@ mention menu",
      prepare: async (page) => {
        await page.keyboard.press("Escape");
        await composer(page, "Message #design").click();
      },
      act: (page) => page.keyboard.type("@"),
      target: { selector: "#composer-suggestions [role=option]" },
    },
    {
      action: "switch to general",
      prepare: (page) => page.keyboard.press("Escape"),
      act: (page) =>
        page
          .locator("[data-design=chat-sidebar]")
          .getByRole("link", { name: GENERAL_ROW })
          .click(),
      target: { selector: "article", text: DELETE_SEED },
    },
    {
      action: "send message",
      prepare: async (page) => {
        await composer(page, GENERAL).click();
        await page.keyboard.insertText(SENT);
      },
      act: (page) => page.keyboard.press("Enter"),
      target: { selector: "article", text: SENT },
    },
    {
      action: "edit message save",
      prepare: async (page) => {
        await openMessageMenu(page, EDIT_SEED, "Edit message");
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.insertText(EDITED);
      },
      act: (page) =>
        page.getByRole("button", { name: "Save", exact: true }).click(),
      target: { selector: "article", text: `${EDITED}(edited)` },
    },
    {
      action: "delete message",
      prepare: (page) => openMessageMenu(page, DELETE_SEED, "Delete message"),
      act: (page) =>
        page.getByRole("button", { name: "Delete", exact: true }).click(),
      target: { absent: true, selector: "article", text: DELETE_SEED },
    },
  ];
  for (const step of steps) {
    await test.step(step.action, () => measure(page, step));
  }
});

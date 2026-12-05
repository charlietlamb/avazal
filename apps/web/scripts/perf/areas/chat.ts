import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { Page } from "@playwright/test";
import {
  CHAT_ALL,
  CHAT_SIDEBAR,
  chatLink,
  clearComposer,
  closeMenu,
  DESIGN,
  GENERAL,
  generalComposer,
  type Interaction,
  open,
  openConversation,
  QUIET_MS,
  rail,
  STEP_MS,
  settle,
} from "../scenarios";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../../..", import.meta.url));
const SENT = "Perf send probe";
const EDIT_SEED = "Perf edit seed";
const EDITED = "Perf edited probe";
const REPLY = "Perf reply probe";
const NOTES = "Call notes attached";
const DESIGN_MESSAGE = "Northwind signed page is live";
const THREAD_REPLY = "Looks good. I'll wire the metrics";
const REPLY_COUNT = /\d+ replies/;
const HANDS = /^🙌 \d+$/;
const DELETE_SEED = "Perf delete probe";
const BULK = /^bulk-1\b/;
const BULK_OTHER = /^bulk-12\b/;
const DANIEL = /\bDaniel Ortiz\b/;
const DANIEL_MESSAGE = "Pushed the export fix";
const NEWEST = "Bulk message 1999 ";
const OLDER = "Bulk message 1930 ";
const HISTORY_SCROLL_PX = 3000;
const SIDEBAR_END_PX = 20_000;
const LONG_ROOT = "bulk message 1800 needs a look";
const LONG_THREAD = 60;
const LONG_REPLY = "Long thread reply";
const LONG_LAST = `${LONG_REPLY} ${LONG_THREAD}`;
const DIGITS = /\d+/;
const JUMPED = "Bulk message 1234 ";
const SEARCH_RESULT = 'main a[aria-label*="bulk message" i]';
const LONG_REPLIES = /60 replies/;
const LAST_MESSAGE = "[data-index]:last-child article:last-of-type";
const THREAD_PANE = "[aria-label=Thread]";

const message = (page: Page, text: string) =>
  page.getByRole("article").filter({ hasText: text }).last();

const openGeneral = async (page: Page) => {
  await open(page, CHAT_ALL, CHAT_SIDEBAR);
  await openConversation(page, GENERAL);
};

const closeThread = async (page: Page) => {
  const pane = page.locator(THREAD_PANE);
  if ((await pane.count()) === 0) {
    return;
  }
  await pane.locator("[aria-label^=Close]").first().click({ timeout: STEP_MS });
  await pane.waitFor({ state: "detached", timeout: STEP_MS });
};

const openDesign = async (page: Page) => {
  await open(page, CHAT_ALL, CHAT_SIDEBAR);
  await openConversation(page, DESIGN);
  await closeThread(page);
};

const typeInto = async (page: Page, name: string, text: string) => {
  await page
    .getByRole("textbox", { name, exact: true })
    .click({ timeout: STEP_MS });
  await page.keyboard.insertText(text);
};

const sendAndSettle = async (page: Page, text: string) => {
  await typeInto(page, "Message #general", text);
  await page.keyboard.press("Enter");
  await message(page, text).waitFor({ timeout: STEP_MS });
  await settle(page);
};

const openThread = async (page: Page) => {
  await message(page, DESIGN_MESSAGE)
    .getByRole("link", { name: REPLY_COUNT })
    .click({ timeout: STEP_MS });
  await page
    .locator(THREAD_PANE)
    .getByRole("article")
    .filter({ hasText: THREAD_REPLY })
    .waitFor({ timeout: STEP_MS });
  await settle(page);
};

const handsOn = (page: Page) =>
  message(page, NOTES).getByRole("button", {
    name: HANDS,
  });

const unreact = async (page: Page) => {
  const pressed = message(page, NOTES).locator("button[aria-pressed=true]", {
    hasText: "🙌",
  });
  if ((await pressed.count()) > 0) {
    await pressed.first().click({ timeout: STEP_MS });
    await settle(page);
  }
};

const DEVICE_CACHE = "avazal-device-cache";
const BLANK = "/favicon-dev.svg";

const forgetCachedHistory = async (page: Page) => {
  await page.goto(BLANK, { timeout: STEP_MS });
  await page.evaluate(
    (name) =>
      new Promise((resolve) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = resolve;
        request.onerror = resolve;
        request.onblocked = resolve;
      }),
    DEVICE_CACHE
  );
};

const searchUrl = (text: string) =>
  `/w/chat?view=search&q=${encodeURIComponent(`"${text.trim()}"`)}`;

const openFromSearch = async (page: Page, text: string) => {
  await open(page, searchUrl(text), SEARCH_RESULT);
  await page.locator(SEARCH_RESULT).first().click({ timeout: STEP_MS });
  await message(page, text).waitFor({ timeout: STEP_MS });
  await settle(page);
};

const bulkSeeded = async (page: Page) => {
  await open(page, CHAT_ALL, CHAT_SIDEBAR);
  if ((await chatLink(page, BULK).count()) > 0) {
    return null;
  }
  if (!process.env.DATABASE_URL) {
    return "no DATABASE_URL to seed the bulk conversations";
  }
  execFileSync("bun", ["run", SEED_SCRIPT, "bulk"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
  return null;
};

const replyCount = async (page: Page) => {
  const link = message(page, LONG_ROOT).getByRole("link", {
    name: REPLY_COUNT,
  });
  if ((await link.count()) === 0) {
    return 0;
  }
  return Number((await link.first().textContent())?.match(DIGITS)?.[0] ?? 0);
};

const longThreadSeeded = async (page: Page) => {
  const skipped = await bulkSeeded(page);
  if (skipped !== null) {
    return skipped;
  }
  await openFromSearch(page, LONG_ROOT);
  const { searchParams } = new URL(page.url());
  const path = `/v1/chat/conversations/${searchParams.get("conversation")}/messages`;
  const threadRootId: unknown = JSON.parse(
    searchParams.get("message") ?? "null"
  );
  const missing = Math.max(0, LONG_THREAD - (await replyCount(page)));
  await Array.from({ length: missing }, (_, index) => index).reduce(
    (sent, index) =>
      sent.then(() =>
        page.request.post(path, {
          data: {
            content: plainRichText(
              `${LONG_REPLY} ${LONG_THREAD - missing + index + 1}`
            ),
            threadRootId,
          },
        })
      ),
    Promise.resolve() as Promise<unknown>
  );
  return null;
};

export const CHAT: readonly Interaction[] = [
  {
    name: "chat send message",
    setup: async (page) => {
      await openGeneral(page);
      await typeInto(page, "Message #general", SENT);
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.press("Enter"),
    target: { selector: LAST_MESSAGE, text: SENT },
  },
  {
    name: "chat add reaction",
    setup: async (page) => {
      await openDesign(page);
      await unreact(page);
    },
    act: (page) => handsOn(page).click({ timeout: STEP_MS }),
    target: { selector: "article button[aria-pressed=true]", text: "🙌" },
    cleanup: unreact,
  },
  {
    name: "chat edit message save",
    setup: async (page) => {
      await openGeneral(page);
      await sendAndSettle(page, EDIT_SEED);
      const sent = message(page, EDIT_SEED);
      await sent.hover();
      await sent
        .getByRole("button", { name: "More actions" })
        .click({ timeout: STEP_MS });
      await page
        .getByRole("menuitem", { name: "Edit message" })
        .click({ timeout: STEP_MS });
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText(EDITED);
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) =>
      page
        .getByRole("button", { name: "Save", exact: true })
        .click({ timeout: STEP_MS }),
    target: { selector: LAST_MESSAGE, text: `${EDITED}(edited)` },
  },
  {
    name: "chat open thread",
    setup: openDesign,
    act: (page) =>
      message(page, DESIGN_MESSAGE)
        .getByRole("link", { name: REPLY_COUNT })
        .click({ timeout: STEP_MS }),
    target: { selector: `${THREAD_PANE} article`, text: THREAD_REPLY },
  },
  {
    name: "chat thread reply",
    setup: async (page) => {
      await openDesign(page);
      await openThread(page);
      await typeInto(page, "Reply…", REPLY);
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.press("Enter"),
    target: { selector: `${THREAD_PANE} ${LAST_MESSAGE}`, text: REPLY },
  },
  {
    name: "composer # keystroke → suggestions",
    setup: async (page) => {
      await openGeneral(page);
      await clearComposer(page);
      await page.keyboard.type("#");
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.type("d"),
    target: { selector: "#composer-suggestions [role=option]" },
    cleanup: clearComposer,
  },
  {
    name: "chat activity screen",
    setup: openGeneral,
    act: (page) => rail(page, "Notifications").click({ timeout: STEP_MS }),
    target: { selector: "[aria-label='Notifications conversations'] a" },
  },
  {
    name: "chat browse channels dialog",
    setup: async (page) => {
      await openGeneral(page);
      await page
        .locator("[data-design=workspace-menu-trigger]")
        .click({ timeout: STEP_MS });
      await page
        .getByRole("menuitem", { name: "Browse channels" })
        .waitFor({ timeout: STEP_MS });
    },
    act: (page) =>
      page
        .getByRole("menuitem", { name: "Browse channels" })
        .click({ timeout: STEP_MS }),
    target: { selector: "[data-design=browse-channel-row]" },
    cleanup: closeMenu,
  },
  {
    name: "chat new message dialog",
    setup: openGeneral,
    act: (page) =>
      page.locator("[data-design=nav-compose]").click({ timeout: STEP_MS }),
    target: { selector: "[role=dialog] input" },
    cleanup: closeMenu,
  },
  {
    name: "chat new message keystroke → people",
    setup: async (page) => {
      await openGeneral(page);
      await page
        .locator("[data-design=nav-compose]")
        .click({ timeout: STEP_MS });
      await page
        .locator("[role=dialog] input")
        .first()
        .waitFor({ timeout: STEP_MS });
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.press("m"),
    target: { selector: "[role=dialog] [role=option]" },
    cleanup: closeMenu,
  },
  {
    name: "Cmd K select conversation",
    setup: async (page) => {
      await openGeneral(page);
      await generalComposer(page).click({ timeout: STEP_MS });
      await page.keyboard.press("ControlOrMeta+k");
      await page
        .locator("[role=dialog] [role=option]")
        .first()
        .waitFor({ timeout: STEP_MS });
      await page.keyboard.type("design");
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.press("Enter"),
    target: { selector: "article", text: DESIGN_MESSAGE },
  },
  {
    name: "chat delete message",
    setup: async (page) => {
      await openGeneral(page);
      await sendAndSettle(page, DELETE_SEED);
      const sent = message(page, DELETE_SEED);
      await sent.hover();
      await sent
        .getByRole("button", { name: "More actions" })
        .click({ timeout: STEP_MS });
      await page
        .getByRole("menuitem", { name: "Delete message" })
        .click({ timeout: STEP_MS });
      await page
        .getByRole("alertdialog")
        .or(page.getByRole("dialog"))
        .first()
        .waitFor({ timeout: STEP_MS });
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) =>
      page
        .getByRole("button", { name: "Delete", exact: true })
        .click({ timeout: STEP_MS }),
    target: { absent: true, selector: "article", text: DELETE_SEED },
  },
  {
    name: "chat close thread",
    setup: async (page) => {
      await openDesign(page);
      await openThread(page);
    },
    act: (page) =>
      page
        .locator(`${THREAD_PANE} [aria-label^=Close]`)
        .first()
        .click({ timeout: STEP_MS }),
    target: { absent: true, selector: THREAD_PANE },
  },
  {
    name: "chat DM switch",
    setup: async (page) => {
      await openGeneral(page);
      await page.locator(CHAT_SIDEBAR).hover();
      await page.mouse.wheel(0, SIDEBAR_END_PX);
      await chatLink(page, DANIEL).waitFor({ timeout: STEP_MS });
      await settle(page);
    },
    act: (page) => chatLink(page, DANIEL).click({ timeout: STEP_MS }),
    target: { selector: "article", text: DANIEL_MESSAGE },
  },
  {
    name: "chat big channel switch (first visit)",
    seeded: bulkSeeded,
    setup: async (page) => {
      await forgetCachedHistory(page);
      await openGeneral(page);
    },
    act: (page) => chatLink(page, BULK_OTHER).click({ timeout: STEP_MS }),
    target: { selector: "article", text: NEWEST },
  },
  {
    name: "chat open long thread (60 replies)",
    seeded: longThreadSeeded,
    setup: async (page) => {
      await forgetCachedHistory(page);
      await openFromSearch(page, LONG_ROOT);
      await closeThread(page);
    },
    act: (page) =>
      message(page, LONG_ROOT)
        .getByRole("link", { name: LONG_REPLIES })
        .click({ timeout: STEP_MS }),
    target: { selector: `${THREAD_PANE} article`, text: LONG_LAST },
  },
  {
    name: "chat jump to message from search",
    seeded: bulkSeeded,
    setup: (page) => open(page, searchUrl(JUMPED), SEARCH_RESULT),
    act: (page) =>
      page.locator(SEARCH_RESULT).first().click({ timeout: STEP_MS }),
    target: { selector: "[data-linked-message] article", text: JUMPED },
  },
  {
    name: "composer @ → mention menu",
    setup: async (page) => {
      await openGeneral(page);
      await clearComposer(page);
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.type("@"),
    target: { selector: "#composer-suggestions [role=option]" },
    cleanup: clearComposer,
  },
  {
    name: "composer emoji menu",
    setup: openGeneral,
    act: (page) =>
      page.getByRole("button", { name: "Emoji" }).click({ timeout: STEP_MS }),
    target: { selector: "[aria-label='Emoji results'] [aria-label^=':']" },
    cleanup: closeMenu,
  },
  {
    name: "chat history scroll up",
    seeded: bulkSeeded,
    setup: async (page) => {
      await forgetCachedHistory(page);
      await open(page, CHAT_ALL, CHAT_SIDEBAR);
      await openConversation(page, BULK);
      await message(page, NEWEST).hover({ timeout: STEP_MS });
      await settle(page);
    },
    act: (page) => page.mouse.wheel(0, -HISTORY_SCROLL_PX),
    target: { committed: true, selector: "article", text: OLDER },
  },
];

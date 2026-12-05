import type { Page } from "@playwright/test";
import type { Target } from "./probe";

export const STEP_MS = Number(process.env.PERF_STEP_TIMEOUT_MS ?? 15_000);
export const QUIET_MS = 600;
const IDLE_MS = 5000;

export interface Load {
  readonly name: string;
  readonly path: string;
  readonly target: string;
}

export interface Interaction {
  readonly act: (page: Page) => Promise<void>;
  readonly cleanup?: (page: Page) => Promise<void>;
  readonly name: string;
  readonly seeded?: (page: Page) => Promise<string | null>;
  readonly setup: (page: Page) => Promise<void>;
  readonly target: Target;
}

export interface Unseeded {
  readonly name: string;
  readonly reason: string;
}

export const LIST = "ul[data-view]";
export const SIDEBAR = "[data-design=sidebar]";
export const CHAT_SIDEBAR = "[data-design=chat-sidebar]";
export const CHAT_ALL = "/w/chat?tab=all";
export const WEEK = "[data-week-view]";
const DESIGN_MESSAGE = "Northwind signed page is live";
export const GENERAL = /^general\b/;
export const DESIGN = /^design\b/;
const PILOT_PLAN = /Pilot plan/;
const MESSAGES = /^Messages$/;
const SETTINGS_MENU_ITEM = /^Settings/;
const CANVAS = { selector: "h1", text: "Northwind pilot plan" } as const;

export const LOADS: readonly Load[] = [
  { name: "inbox", path: "/w", target: LIST },
  { name: "inbox updates", path: "/w?tab=updates", target: LIST },
  { name: "chat", path: "/w/chat", target: CHAT_SIDEBAR },
  { name: "settings/profile", path: "/w/settings/profile", target: "main h1" },
  { name: "settings/members", path: "/w/settings/members", target: "main h1" },
];

export const settle = async (page: Page) => {
  await page
    .waitForLoadState("networkidle", { timeout: IDLE_MS })
    .catch(() => undefined);
  await page.waitForTimeout(QUIET_MS);
};

export const open = async (page: Page, path: string, ready: string) => {
  await page.goto(path, { timeout: STEP_MS });
  await page.locator(ready).first().waitFor({ timeout: STEP_MS });
  await settle(page);
};

export const conversationTab = (page: Page, name: RegExp) =>
  page
    .getByRole("navigation", { name: "Conversation tabs" })
    .getByRole("link", { name });

export const rail = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: label });

export const filter = (page: Page, label: string) =>
  page.locator("nav[aria-label=Filters] a").filter({ hasText: label });

export const chatLink = (page: Page, name: RegExp) =>
  page.locator(CHAT_SIDEBAR).getByRole("link", { name });

export const openConversation = async (page: Page, name: RegExp) => {
  const href = await chatLink(page, name).getAttribute("href", {
    timeout: STEP_MS,
  });
  const { searchParams } = new URL(href ?? "", page.url());
  const id = searchParams.get("open") ?? searchParams.get("conversation");
  await open(page, `${CHAT_ALL}&conversation=${id}`, "article");
};

export const generalComposer = (page: Page) =>
  page.getByRole("textbox", { name: "Message #general", exact: true });

export const clearComposer = async (page: Page) => {
  await page.keyboard.press("Escape");
  await generalComposer(page).click({ timeout: STEP_MS });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
};

export const closeMenu = async (page: Page) => {
  await page.keyboard.press("Escape");
};

export const count = (page: Page, path: string) =>
  page.evaluate(async (path) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`${path} failed: ${response.status}`);
    }
    const body: unknown = await response.json();
    if (Array.isArray(body)) {
      return body.length;
    }
    const nodes = (body as { nodes?: unknown[] }).nodes;
    return nodes?.length ?? 0;
  }, path);

export const openMenu = async (page: Page) => {
  await open(page, "/w?tab=needs_reply", LIST);
  await page.keyboard.press("ControlOrMeta+k");
  await page
    .locator("[role=dialog] [role=option]")
    .first()
    .waitFor({ timeout: STEP_MS });
  await page.waitForTimeout(QUIET_MS);
};

export const INTERACTIONS: readonly Interaction[] = [
  {
    name: "inbox → updates tab",
    setup: (page) => open(page, "/w?tab=needs_reply", LIST),
    act: (page) => filter(page, "Updates").click({ timeout: STEP_MS }),
    target: { selector: "ul[data-view='tab:updates']" },
  },
  {
    name: "updates → needs reply tab",
    setup: (page) => open(page, "/w?tab=updates", LIST),
    act: (page) => filter(page, "Needs reply").click({ timeout: STEP_MS }),
    target: { selector: "ul[data-view='tab:needs_reply']" },
  },
  {
    name: "inbox → open thread",
    setup: (page) => open(page, "/w?tab=needs_reply", "[data-thread]"),
    act: (page) =>
      page.locator("[data-thread]").first().click({ timeout: STEP_MS }),
    target: { selector: "article h1" },
  },
  {
    name: "chat → settings (account menu)",
    setup: async (page) => {
      await page.goto(CHAT_ALL, { waitUntil: "commit", timeout: STEP_MS });
      await page.locator(CHAT_SIDEBAR).waitFor({ timeout: STEP_MS });
      await page
        .getByRole("navigation", { name: "Apps" })
        .getByRole("button", { name: "Account and status" })
        .click({ timeout: STEP_MS });
    },
    act: (page) =>
      page.getByRole("menuitem", { name: SETTINGS_MENU_ITEM }).click({
        timeout: STEP_MS,
      }),
    target: { selector: "main h1", text: "Profile" },
  },
  {
    name: "settings profile → members",
    setup: (page) => open(page, "/w/settings/profile", "main h1"),
    act: (page) =>
      page
        .locator('a[href="/w/settings/members"]')
        .first()
        .click({ timeout: STEP_MS }),
    target: { selector: "main h1", text: "Members" },
  },
  {
    name: "settings → inbox (rail)",
    setup: (page) => open(page, "/w/settings/profile", "main h1"),
    act: (page) => rail(page, "Email").click({ timeout: STEP_MS }),
    target: { selector: LIST },
  },
  {
    name: "chat space switch (rail)",
    setup: (page) => open(page, "/w?tab=needs_reply", LIST),
    act: (page) => rail(page, "Home").click({ timeout: STEP_MS }),
    target: { selector: CHAT_SIDEBAR },
  },
  {
    name: "chat conversation switch (first visit)",
    setup: async (page) => {
      await open(page, CHAT_ALL, CHAT_SIDEBAR);
      await openConversation(page, GENERAL);
    },
    act: (page) => chatLink(page, DESIGN).click({ timeout: STEP_MS }),
    target: { selector: "article", text: DESIGN_MESSAGE },
  },
  {
    name: "chat conversation switch (seen before)",
    setup: async (page) => {
      await open(page, CHAT_ALL, CHAT_SIDEBAR);
      await openConversation(page, DESIGN);
      await openConversation(page, GENERAL);
    },
    act: (page) => chatLink(page, DESIGN).click({ timeout: STEP_MS }),
    target: { selector: "article", text: DESIGN_MESSAGE },
  },
  {
    name: "canvas open",
    setup: async (page) => {
      await open(page, CHAT_ALL, CHAT_SIDEBAR);
      await openConversation(page, DESIGN);
    },
    act: (page) =>
      conversationTab(page, PILOT_PLAN).click({ timeout: STEP_MS }),
    target: CANVAS,
  },
  {
    name: "canvas reopen",
    setup: async (page) => {
      await open(page, CHAT_ALL, CHAT_SIDEBAR);
      await openConversation(page, DESIGN);
      await conversationTab(page, PILOT_PLAN).click({ timeout: STEP_MS });
      await page
        .locator(CANVAS.selector, { hasText: CANVAS.text })
        .first()
        .waitFor({ timeout: STEP_MS });
      await conversationTab(page, MESSAGES).click({ timeout: STEP_MS });
      await settle(page);
    },
    act: (page) =>
      conversationTab(page, PILOT_PLAN).click({ timeout: STEP_MS }),
    target: CANVAS,
  },
  {
    name: "Cmd K open → results",
    setup: (page) => open(page, "/w?tab=needs_reply", LIST),
    act: (page) => page.keyboard.press("ControlOrMeta+k"),
    target: { selector: "[role=dialog] [role=option]" },
    cleanup: closeMenu,
  },
  {
    name: "Cmd K keystroke → results",
    setup: openMenu,
    act: (page) => page.keyboard.press("d"),
    target: { selector: "[role=dialog] [role=listbox]" },
    cleanup: closeMenu,
  },
  {
    name: "composer @ keystroke → suggestions",
    setup: async (page) => {
      await open(page, CHAT_ALL, CHAT_SIDEBAR);
      await openConversation(page, GENERAL);
      await clearComposer(page);
      await page.keyboard.type("@");
      await page.waitForTimeout(QUIET_MS);
    },
    act: (page) => page.keyboard.type("m"),
    target: { selector: "#composer-suggestions [role=option]" },
    cleanup: clearComposer,
  },
  {
    name: "mail To keystroke → suggestions",
    seeded: async (page) => {
      await page.goto("/w", { timeout: STEP_MS });
      return (await count(page, "/v1/contacts")) > 0
        ? null
        : "the dev sign-in test org has no contacts, so To has nothing to suggest";
    },
    setup: async (page) => {
      await open(page, "/w?compose=new", SIDEBAR);
      await page.getByLabel("To", { exact: true }).click({ timeout: STEP_MS });
    },
    act: (page) => page.keyboard.press("m"),
    target: { selector: "[role=listbox] [role=option]" },
    cleanup: closeMenu,
  },
];

const CONNECT_CALENDAR = "Connect Google Calendar";

const calendarConnected = async (page: Page) => {
  await page.goto("/w/calendar", { timeout: STEP_MS });
  const connect = page.getByRole("button", { name: CONNECT_CALENDAR });
  await page.locator(WEEK).or(connect).first().waitFor({ timeout: STEP_MS });
  await settle(page);
  return (await connect.count()) === 0 && (await page.locator(WEEK).count()) > 0
    ? null
    : "the dev sign-in test org has no calendar grant, so /calendar shows Connect Google Calendar";
};

export const CALENDAR_WEEK: Interaction = {
  name: "calendar week switch",
  seeded: calendarConnected,
  setup: (page) => open(page, "/w/calendar", WEEK),
  act: (page) =>
    page.getByRole("button", { name: "Next week" }).click({ timeout: STEP_MS }),
  target: { selector: WEEK },
};

export const UNSEEDED: readonly Unseeded[] = [];

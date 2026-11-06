import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import {
  closeMenu,
  count,
  filter,
  type Interaction,
  LIST,
  open,
  rail,
  STEP_MS,
  settle,
} from "../scenarios";

const THREAD = "[data-thread]";
const SUBJECT = "article h1";
const COMPOSER = "[data-design=composer]";
const NEEDS_REPLY = "/?tab=needs_reply";
const SUGGESTION = "[role=listbox] [role=option]";
const BODY =
  "article [data-newest]:not(:has([aria-busy], [data-measuring], [data-skeleton]))";
const ALL = "/";
const FIRST_FRESH_ROW = 5;
const NEWSLETTER = "Linear weekly digest";
const SEED_CONTACTS = fileURLToPath(
  new URL("../../../../server/scripts/perf/seed-contacts.ts", import.meta.url)
);

const openList = (page: Page) => open(page, NEEDS_REPLY, THREAD);

const pointFirst = async (page: Page) => {
  await openList(page);
  await page.keyboard.press("j");
  await page
    .locator(`${THREAD}[data-cursor]`)
    .first()
    .waitFor({ timeout: STEP_MS });
  await settle(page);
};

const openThread = async (page: Page) => {
  await openList(page);
  await page.locator(THREAD).first().click({ timeout: STEP_MS });
  await page.locator(SUBJECT).first().waitFor({ timeout: STEP_MS });
  await settle(page);
};

const openSecondThread = async (page: Page) => {
  await openThread(page);
  const first = await page.locator(SUBJECT).first().textContent();
  await page.keyboard.press("j");
  await page
    .locator(SUBJECT)
    .filter({ hasNotText: first ?? "" })
    .first()
    .waitFor({ timeout: STEP_MS });
  await settle(page);
};

let freshRow = FIRST_FRESH_ROW;
let picked = FIRST_FRESH_ROW;

const pickFreshRow = () => {
  picked = freshRow;
  freshRow += 2;
  return picked;
};

const openAll = (page: Page) => open(page, ALL, THREAD);

const pointFresh = async (page: Page) => {
  pickFreshRow();
  await openAll(page);
};

const openFresh = async (page: Page) => {
  await openAll(page);
  await page.locator(THREAD).nth(pickFreshRow()).click({ timeout: STEP_MS });
  await page.locator(BODY).first().waitFor({ timeout: STEP_MS });
  await settle(page);
};

const undoDone = async (page: Page) => {
  await page
    .getByRole("button", { name: "Undo" })
    .first()
    .click({ timeout: STEP_MS });
  await settle(page);
};

const key = (name: string) => (page: Page) => page.keyboard.press(name);

const chord = (first: string, second: string) => async (page: Page) => {
  await page.keyboard.press(first);
  await page.keyboard.press(second);
};

const closeCompose = async (page: Page) => {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await settle(page);
};

const settingsLink = (page: Page, path: string) =>
  page
    .locator(`nav[aria-label=Settings] a[href="${path}"]`)
    .first()
    .click({ timeout: STEP_MS });

const SETTINGS = [
  ["profile", "Profile"],
  ["appearance", "Appearance"],
  ["scheduling", "Scheduling"],
  ["organization", "General"],
  ["members", "Members"],
  ["billing", "Billing"],
  ["mailboxes", "Connected accounts"],
  ["sending-health", "Sending health"],
  ["senders", "Senders"],
  ["slack", "Slack"],
  ["drafts", "Drafts"],
  ["labels", "Labels"],
  ["slack-import", "Slack import"],
] as const;

const settingsNavigation = ([id, title]: (typeof SETTINGS)[number]) => {
  const from = id === "profile" ? "/settings/members" : "/settings/profile";
  return {
    name: `settings → ${id}`,
    setup: (page) => open(page, from, "main h1"),
    act: (page) => settingsLink(page, `/settings/${id}`),
    target: { selector: "main h1", text: title },
  } satisfies Interaction;
};

const seedContacts = async (page: Page) => {
  await page.goto("/", { timeout: STEP_MS });
  if ((await count(page, "/v1/contacts")) === 0) {
    execFileSync("bun", [SEED_CONTACTS], { stdio: "inherit" });
  }
  return (await count(page, "/v1/contacts")) > 0
    ? null
    : "projecting the test org's threads into contacts left none";
};

export const MAIL: readonly Interaction[] = [
  {
    name: "mail inbox → updates tab",
    setup: (page) => open(page, NEEDS_REPLY, LIST),
    act: (page) => filter(page, "Updates").click({ timeout: STEP_MS }),
    target: { selector: "ul[data-view='tab:updates']" },
  },
  {
    name: "mail go to waiting (g w)",
    setup: (page) => open(page, NEEDS_REPLY, LIST),
    act: chord("g", "w"),
    target: { selector: "ul[data-view='tab:waiting']" },
  },
  {
    name: "mail open thread (Enter)",
    setup: pointFirst,
    act: key("Enter"),
    target: { selector: SUBJECT },
  },
  {
    name: "mail next thread (j)",
    setup: openThread,
    act: key("j"),
    target: { selector: SUBJECT },
  },
  {
    name: "mail previous thread (k)",
    setup: openSecondThread,
    act: key("k"),
    target: { selector: SUBJECT },
  },
  {
    name: "mail open unopened thread body (click)",
    setup: pointFresh,
    act: (page) => page.locator(THREAD).nth(picked).click({ timeout: STEP_MS }),
    target: { selector: BODY },
  },
  {
    name: "mail next unopened thread body (j)",
    setup: openFresh,
    act: key("j"),
    target: { selector: BODY },
  },
  {
    name: "mail open HTML newsletter body (click)",
    setup: (page) => open(page, "/?tab=updates", THREAD),
    act: (page) =>
      page
        .locator(THREAD)
        .filter({ hasText: NEWSLETTER })
        .first()
        .click({ timeout: STEP_MS }),
    target: { selector: BODY },
  },
  {
    name: "mail close thread (Escape)",
    setup: openThread,
    act: key("Escape"),
    target: { selector: LIST },
  },
  {
    name: "mail done from list (e)",
    setup: pointFirst,
    act: key("e"),
    target: { selector: LIST },
    cleanup: undoDone,
  },
  {
    name: "mail done from thread (e)",
    setup: openThread,
    act: key("e"),
    target: { selector: SUBJECT },
    cleanup: undoDone,
  },
  {
    name: "mail mark unread (shift+u)",
    setup: async (page) => {
      await openThread(page);
      await page.keyboard.press("Escape");
      await page.locator(LIST).first().waitFor({ timeout: STEP_MS });
      await settle(page);
    },
    act: key("Shift+U"),
    target: { selector: `${THREAD}[data-unread]` },
    cleanup: key("Shift+I"),
  },
  {
    name: "mail open compose (c)",
    setup: (page) => open(page, NEEDS_REPLY, LIST),
    act: key("c"),
    target: { selector: COMPOSER },
    cleanup: closeCompose,
  },
  {
    name: "mail forward (f)",
    setup: openThread,
    act: key("f"),
    target: { selector: COMPOSER },
    cleanup: closeCompose,
  },
  {
    name: "mail To keystroke → suggestions (seeded contacts)",
    seeded: seedContacts,
    setup: async (page) => {
      await open(page, "/?compose=new", COMPOSER);
      await page.getByLabel("To", { exact: true }).click({ timeout: STEP_MS });
    },
    act: key("m"),
    target: { selector: SUGGESTION },
    cleanup: async (page) => {
      await closeMenu(page);
      await page.keyboard.press("Backspace");
    },
  },
  {
    name: "mail drafts folder (g d)",
    setup: (page) => open(page, NEEDS_REPLY, LIST),
    act: chord("g", "d"),
    target: { selector: "ul[data-view='folder:drafts']" },
  },
  {
    name: "settings open (mod+,)",
    setup: (page) => open(page, NEEDS_REPLY, LIST),
    act: key("ControlOrMeta+,"),
    target: { selector: "main h1" },
  },
  {
    name: "settings → inbox (rail, from labels)",
    setup: (page) => open(page, "/settings/labels", "main h1"),
    act: (page) => rail(page, "Email").click({ timeout: STEP_MS }),
    target: { selector: LIST },
  },
  ...SETTINGS.map(settingsNavigation),
];

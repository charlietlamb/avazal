import { expect, type Page } from "@playwright/test";
import { chatSidebar, message } from "../chat";
import { contentOf } from "./content";
import {
  composerReady,
  currentConversation,
  type Fuzz,
  mainComposer,
  storedCount,
  stream,
  tokenFor,
} from "./model";

const ARRIVAL_MS = 20_000;
const CHAT_PATH = /\/w\/chat/;
const LINKS_WAIT_MS = 10_000;
const COMMAND_CLOSE_MS = 2000;

const conversationLinks = (page: Page) =>
  chatSidebar(page).locator('a[href*="conversation="]');

const backToChat = async (page: Page) => {
  if (!CHAT_PATH.test(new URL(page.url()).pathname)) {
    await page
      .getByRole("navigation", { name: "Apps" })
      .getByRole("link", { name: "Home" })
      .click();
  }
  await expect(chatSidebar(page)).toBeVisible();
};

export const openConversation = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  await backToChat(page);
  const links = conversationLinks(page);
  await links
    .first()
    .waitFor({ timeout: LINKS_WAIT_MS })
    .catch(() => undefined);
  const count = await links.count();
  if (count === 0) {
    return "skip: no conversations";
  }
  const link = links.nth(rng.int(0, count - 1));
  const label = (await link.textContent())?.trim().slice(0, 30) ?? "";
  await link.click();
  return label;
};

export const switchSpace = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const space = rng.pick(["Email", "Calendar"] as const);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: space })
    .click();
  await page.waitForTimeout(rng.int(0, 400));
  await backToChat(page);
  return space;
};

export const commandMenu = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  await backToChat(page);
  await page.keyboard.press("Meta+k");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  if (rng.chance(0.3)) {
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    return "escape";
  }
  const query = rng.pick(["gen", "des", "eng", "cus", "ran"] as const);
  await page.keyboard.insertText(query);
  await page.waitForTimeout(150);
  await page.keyboard.press("Enter");
  const matched = await dialog
    .waitFor({ state: "hidden", timeout: COMMAND_CLOSE_MS })
    .then(() => true)
    .catch(() => false);
  if (!matched) {
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    return `${query} (no match)`;
  }
  if (!CHAT_PATH.test(new URL(page.url()).pathname)) {
    const left = new URL(page.url()).pathname;
    await backToChat(page);
    return `${query} (left chat for ${left})`;
  }
  return query;
};

export const stepTabs = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  await backToChat(page);
  const key = rng.pick([
    "Control+Tab",
    "Control+Shift+Tab",
    "Meta+Shift+BracketRight",
    "Meta+Shift+BracketLeft",
    "Meta+BracketLeft",
    "Meta+BracketRight",
  ] as const);
  const presses = rng.int(1, 4);
  for (let index = 0; index < presses; index += 1) {
    await page.keyboard.press(key);
  }
  await backToChat(page);
  return `${key} x${presses}`;
};

const readingAnchor = (element: Element, id: string | null) => {
  const top = element.getBoundingClientRect().top;
  const rows = [...element.querySelectorAll<HTMLElement>("[data-message]")];
  const row =
    id === null
      ? (rows.find((item) => item.getBoundingClientRect().top >= top) ??
        rows.find((item) => item.getBoundingClientRect().bottom > top))
      : rows.find((item) => item.dataset.message === id);
  if (row === undefined) {
    return null;
  }
  const box = row.getBoundingClientRect();
  return {
    height: box.height,
    id: row.dataset.message ?? "",
    scrollTop: element.scrollTop,
    scrollerTop: top,
    top: box.top,
  };
};

export const scrollDuringIncoming = async (fuzz: Fuzz) => {
  const { page, peer, rng } = fuzz;
  const conversation = currentConversation(page);
  const scroller = stream(page);
  if (conversation === null || (await scroller.count()) === 0) {
    return "skip: no stream";
  }
  const up = rng.chance(0.5) ? rng.int(200, 1500) : 0;
  await scroller.hover();
  await page.mouse.wheel(0, -up);
  await page.waitForTimeout(200);
  const atBottom = await scroller.evaluate(
    (element) =>
      element.scrollHeight - element.scrollTop - element.clientHeight <= 48
  );
  const anchor = await scroller.evaluate(readingAnchor, null);
  await peer.goto(
    new URL(`/w/chat?conversation=${conversation}`, peer.url()).toString()
  );
  const box = mainComposer(peer);
  if (!(await composerReady(box))) {
    return "skip: peer cannot post";
  }
  const tokens = Array.from({ length: rng.int(1, 3) }, () => tokenFor(fuzz));
  for (const token of tokens) {
    await box.click();
    await peer.keyboard.insertText(`${token} ${contentOf(rng, "short")}`);
    await box.press("Enter");
    fuzz.sent.set(token, {
      conversation,
      deleted: false,
      thread: false,
      token,
    });
    await expect(message(peer, token)).toBeVisible({ timeout: ARRIVAL_MS });
  }
  const last = tokens.at(-1) ?? "";
  if (atBottom) {
    await expect(
      stream(page).getByRole("article").filter({ hasText: last })
    ).toHaveCount(1, {
      timeout: ARRIVAL_MS,
    });
    await expect(message(stream(page), last)).toBeInViewport();
  } else {
    await expect
      .poll(() => storedCount(page, conversation, last), {
        timeout: ARRIVAL_MS,
      })
      .toBe(1);
    await page.waitForTimeout(500);
    if (anchor !== null) {
      const after = await scroller.evaluate(readingAnchor, anchor.id);
      expect(
        after === null ? null : Math.abs(after.top - anchor.top),
        `reading position held on ${anchor.id} while messages arrived: ${JSON.stringify({ after, before: anchor })}`
      ).toBeLessThanOrEqual(2);
    }
  }
  return `${atBottom ? "bottom" : `up ${up}`} +${tokens.length}`;
};

export const offlineSend = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const conversation = currentConversation(page);
  const box = mainComposer(page);
  if (conversation === null || !(await composerReady(box))) {
    return "skip: no composer";
  }
  fuzz.offline = true;
  await page.context().setOffline(true);
  const token = tokenFor(fuzz);
  await box.click();
  await page.keyboard.insertText(`${token} ${contentOf(rng, "short")}`);
  await box.press("Enter");
  fuzz.sent.set(token, { conversation, deleted: false, thread: false, token });
  await page.waitForTimeout(rng.int(300, 3000));
  await page.context().setOffline(false);
  await expect(
    stream(page).getByRole("article").filter({ hasText: token })
  ).toHaveCount(1, {
    timeout: ARRIVAL_MS,
  });
  await page.waitForTimeout(1500);
  fuzz.offline = false;
  return token;
};

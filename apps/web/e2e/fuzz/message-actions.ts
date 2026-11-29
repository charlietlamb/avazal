import { expect, type Locator, type Page } from "@playwright/test";
import { chatSidebar, message } from "../chat";
import { layoutScore, settle, shiftReport, takeShifts } from "../layout-shift";
import { CONTENT_WEIGHTS, contentOf } from "./content";
import {
  composerReady,
  currentConversation,
  type Fuzz,
  mainComposer,
  type SentMessage,
  stream,
  threadPane,
  tokenFor,
} from "./model";

const ARRIVAL_MS = 20_000;
const HOVER_SETTLE_MS = 1000;
const TOKEN_PREFIX = /^fz/;
const CLOSE_THREAD = /^Close (thread|pane)$/;
const REACTIONS = ["tada", "eyes", "rocket", "fire", "100"] as const;

const typeInto = async (page: Page, box: Locator, text: string) => {
  await box.click();
  await box.press("ControlOrMeta+a");
  await box.press("Backspace");
  await page.keyboard.insertText(text);
  if (await page.getByRole("listbox").isVisible()) {
    await page.keyboard.press("Escape");
  }
};

const ownVisible = async (fuzz: Fuzz): Promise<SentMessage | null> => {
  const conversation = currentConversation(fuzz.page);
  const candidates = [...fuzz.sent.values()].filter(
    (sent) =>
      sent.conversation === conversation && !sent.deleted && !sent.thread
  );
  for (const sent of [...candidates].reverse()) {
    if (await message(stream(fuzz.page), sent.token).isVisible()) {
      return sent;
    }
  }
  return null;
};

export const send = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const conversation = currentConversation(page);
  const box = mainComposer(page);
  if (conversation === null || !(await composerReady(box))) {
    return "skip: no composer";
  }
  const token = tokenFor(fuzz);
  const kind = rng.weighted(CONTENT_WEIGHTS);
  await typeInto(page, box, `${token} ${contentOf(rng, kind)}`);
  await settle(page);
  await takeShifts(page);
  await box.press("Enter");
  fuzz.sent.set(token, { conversation, deleted: false, thread: false, token });
  await expect(message(stream(page), token)).toBeVisible({
    timeout: ARRIVAL_MS,
  });
  if (!fuzz.offline) {
    await settle(page);
    const shifts = await takeShifts(page);
    expect(
      layoutScore(shifts),
      `sending ${kind} shifted layout:\n${shiftReport(shifts)}`
    ).toBe(0);
  }
  return `${token} ${kind}`;
};

export const burst = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const conversation = currentConversation(page);
  const box = mainComposer(page);
  if (conversation === null || !(await composerReady(box))) {
    return "skip: no composer";
  }
  const tokens = Array.from({ length: rng.int(3, 6) }, () => tokenFor(fuzz));
  for (const token of tokens) {
    await typeInto(page, box, `${token} ${contentOf(rng, "short")}`);
    await box.press("Enter");
    fuzz.sent.set(token, {
      conversation,
      deleted: false,
      thread: false,
      token,
    });
  }
  for (const token of tokens) {
    await expect(message(stream(page), token)).toBeVisible({
      timeout: ARRIVAL_MS,
    });
  }
  return tokens.join(" ");
};

const openMenu = async (page: Page, row: Locator, item: string) => {
  const more = row.getByRole("button", { name: "More actions" });
  await expect(async () => {
    await row.hover();
    await expect(more).toBeVisible({ timeout: HOVER_SETTLE_MS });
  }).toPass({ timeout: ARRIVAL_MS });
  await more.click();
  await page.getByRole("menuitem", { name: item }).click();
};

export const edit = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const target = await ownVisible(fuzz);
  if (target === null) {
    return "skip: nothing to edit";
  }
  const row = message(stream(page), target.token);
  await openMenu(page, row, "Edit message");
  const editor = page.getByRole("textbox", {
    name: "Edit message",
    exact: true,
  });
  await expect(editor).toBeFocused();
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText(
    `${target.token} edited ${contentOf(rng, rng.weighted(CONTENT_WEIGHTS))}`
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(message(stream(page), target.token)).toContainText("(edited)", {
    timeout: ARRIVAL_MS,
  });
  return target.token;
};

export const remove = async (fuzz: Fuzz) => {
  const { page } = fuzz;
  const target = await ownVisible(fuzz);
  if (target === null) {
    return "skip: nothing to delete";
  }
  await openMenu(page, message(stream(page), target.token), "Delete message");
  const confirm = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  target.deleted = true;
  await expect(
    stream(page).getByRole("article").filter({ hasText: target.token })
  ).toHaveCount(0, {
    timeout: ARRIVAL_MS,
  });
  return target.token;
};

export const react = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const rows = stream(page).getByRole("article");
  const count = await rows.count();
  if (count === 0) {
    return "skip: no rows";
  }
  const row = rows.nth(rng.int(Math.max(0, count - 8), count - 1));
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  const trigger = row.getByRole("button", { name: "Add reaction" }).last();
  if (!(await trigger.isVisible())) {
    return "skip: no reaction button";
  }
  await trigger.click();
  const name = rng.pick(REACTIONS);
  await page.getByRole("textbox", { name: "Search emoji" }).fill(name);
  await page
    .getByRole("button", { name: `:${name}:` })
    .first()
    .click();
  return name;
};

export const threadReply = async (fuzz: Fuzz) => {
  const { page, rng } = fuzz;
  const conversation = currentConversation(page);
  const rows = stream(page).getByRole("article");
  const count = await rows.count();
  if (conversation === null || count === 0) {
    return "skip: no rows";
  }
  const row = rows.nth(rng.int(Math.max(0, count - 6), count - 1));
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  const open = row.getByRole("link", { name: "Reply to thread" });
  if (!(await open.isVisible())) {
    return "skip: no thread button";
  }
  await open.click();
  const pane = threadPane(page);
  const box = pane.getByRole("textbox", { name: "Reply…" });
  await expect(box).toBeVisible();
  const token = tokenFor(fuzz);
  await typeInto(
    page,
    box,
    `${token} ${contentOf(rng, rng.weighted(CONTENT_WEIGHTS))}`
  );
  await box.press("Enter");
  fuzz.sent.set(token, { conversation, deleted: false, thread: true, token });
  await expect(message(pane, token)).toBeVisible({ timeout: ARRIVAL_MS });
  if (rng.chance(0.6)) {
    await pane.getByRole("button", { name: CLOSE_THREAD }).click();
    await expect(pane).toBeHidden();
  }
  return token;
};

export const draft = async (fuzz: Fuzz, switchAway: () => Promise<void>) => {
  const { page, rng } = fuzz;
  const box = mainComposer(page);
  const conversation = currentConversation(page);
  if (conversation === null || !(await composerReady(box))) {
    return "skip: no composer";
  }
  const text = `draft ${tokenFor(fuzz).replace(TOKEN_PREFIX, "fd")} ${contentOf(rng, "short")}`;
  await typeInto(page, box, text);
  await switchAway();
  await chatSidebar(page).locator(`a[href*="${conversation}"]`).first().click();
  await expect(mainComposer(page)).toContainText(text.slice(0, 40));
  await typeInto(page, mainComposer(page), "");
  return text;
};

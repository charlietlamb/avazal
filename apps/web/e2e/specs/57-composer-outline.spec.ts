import { writeFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { connectFakeAgent } from "../agents";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";

const PRIYA_DM = /^P Priya Raman/;
const SHOTS = process.env.E2E_SHOTS_DIR;
const LENGTHS = /(-?[\d.]+)px/g;
const LAYER_SPLIT = /,(?![^(]*\))/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const shot = async (page: Page, name: string) => {
  if (SHOTS !== undefined) {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const cardOf = (input: Locator) =>
  input.locator("xpath=ancestor::*[@data-composer-card][1]");

const shadows = (card: Locator) =>
  card.evaluate((node) => {
    const style = getComputedStyle(node);
    return { radius: style.borderRadius, shadow: style.boxShadow };
  });

const layers = (shadow: string) =>
  shadow.split(LAYER_SPLIT).map((layer) => ({
    inset: layer.includes("inset"),
    lengths: [...layer.matchAll(LENGTHS)].map((match) => Number(match[1])),
  }));

const expectOutlined = async (card: Locator, focused: boolean) => {
  await expect
    .poll(async () => {
      const { radius, shadow } = await shadows(card);
      const all = layers(shadow);
      return {
        radius,
        outline: all.some((layer) => layer.inset),
        drop: all.some((layer) => (layer.lengths[2] ?? 0) !== 0),
        halo: all.some((layer) => !layer.inset && layer.lengths[3] === 3),
      };
    })
    .toEqual({ radius: "12px", outline: true, drop: false, halo: focused });
};

const expectComposer = async (page: Page, input: Locator, name: string) => {
  const card = cardOf(input);
  await input.blur();
  await expect(card).not.toHaveAttribute("data-focused");
  await expectOutlined(card, false);
  await expect(card.getByRole("button", { name: "Send" })).toBeDisabled();
  await shot(page, `${name}-empty`);
  await expectFocusesFromEdge(card, input, "bottom");
  await input.blur();
  await expectFocusesFromEdge(card, input, "top");
  await expect(card).toHaveAttribute("data-focused");
  await expectOutlined(card, true);
};

const expectFocusesFromEdge = async (
  card: Locator,
  input: Locator,
  edge: "bottom" | "top"
) => {
  const box = await card.boundingBox();
  const width = box?.width ?? 0;
  const height = box?.height ?? 0;
  await card.click({
    position: { x: width / 2, y: edge === "top" ? 3 : height - 3 },
  });
  await expect(input).toBeFocused();
};

const typeMultiLine = async (page: Page, input: Locator) => {
  await page.keyboard.insertText("Plan for Thursday:");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.insertText("Ship the outlined composer");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("@Maya");
  await expect(
    page.getByRole("listbox").getByRole("option").first()
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(input.locator("[data-token=MemberMention]")).toBeVisible();
  await page.keyboard.insertText("runs the light-mode pass");
};

const expectStillWhileTyping = async (
  page: Page,
  input: Locator,
  last: Locator
) => {
  const card = cardOf(input);
  const tops = async () => ({
    card: (await card.boundingBox())?.y ?? 0,
    row: (await last.boundingBox())?.y ?? 0,
  });
  const before = await tops();
  await typeMultiLine(page, input);
  await expect.poll(async () => (await tops()).card).toBeLessThan(before.card);
  const after = await tops();
  const stayed = Math.abs(after.row - before.row);
  const tracked = Math.abs(after.row - before.row - (after.card - before.card));
  expect(Math.min(stayed, tracked)).toBeLessThanOrEqual(1);
  const row = await last.boundingBox();
  expect((row?.y ?? 0) + (row?.height ?? 0)).toBeLessThanOrEqual(after.card);
  await expect(card.getByRole("button", { name: "Send" })).toBeEnabled();
};

for (const theme of ["dark", "light"] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
    });

    test(`channel composer is outlined, rings on focus and grows without moving the stream · ${theme}`, async ({
      page,
    }) => {
      await openChat(page);
      await sidebarLink(page, "design").click();
      const input = composer(page, "Message #design");
      await expect(input).toBeVisible();
      await expectComposer(page, input, `channel-${theme}`);
      const last = page.getByRole("article").last();
      await expectStillWhileTyping(page, input, last);
      await shot(page, `channel-${theme}-draft`);

      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.press("Backspace");
      const file = test.info().outputPath("review-v2.pdf");
      writeFileSync(file, "%PDF-1.4\n");
      await cardOf(input)
        .locator("xpath=ancestor::section[@data-composer][1]")
        .locator("input[type=file]")
        .setInputFiles(file);
      await expect(
        cardOf(input).getByRole("listitem", { name: "review-v2.pdf" })
      ).toBeVisible();
      await page.keyboard.insertText("Deck and this morning's export.");
      await expectOutlined(cardOf(input), true);
      await shot(page, `channel-${theme}-file`);
    });

    test(`DM composer is the same outlined card · ${theme}`, async ({
      page,
    }) => {
      await openChat(page);
      await chatSidebar(page).getByRole("link", { name: PRIYA_DM }).click();
      const input = composer(page, "Message Priya Raman");
      await expect(input).toBeVisible();
      await expectComposer(page, input, `dm-${theme}`);
      await expectStillWhileTyping(
        page,
        input,
        page.getByRole("article").last()
      );
    });

    test(`thread reply composer is the same outlined card · ${theme}`, async ({
      page,
    }) => {
      await openChat(page);
      await sidebarLink(page, "design").click();
      await message(page, "Northwind signed page is live")
        .getByRole("link", { name: "3 replies" })
        .click();
      const pane = threadPane(page);
      const input = composer(page, "Reply…");
      await expect(input).toBeVisible();
      await expectComposer(page, input, `thread-${theme}`);
      await expect(cardOf(input).getByText("Also send to")).toBeVisible();
      await expectStillWhileTyping(
        page,
        input,
        pane.getByRole("article").last()
      );
      await shot(page, `thread-${theme}-draft`);
    });

    test(`Agents New run uses the same outlined card · ${theme}`, async ({
      page,
    }) => {
      await connectFakeAgent(page);
      const prompt = page.locator("#prompt");
      await expect(prompt).toBeFocused();
      const card = cardOf(prompt);
      await expectOutlined(card, true);
      await expect(
        card.getByRole("button", { name: "Start run" })
      ).toBeDisabled();
      await shot(page, `agents-${theme}-focused`);
      await prompt.blur();
      await expectOutlined(card, false);
      await shot(page, `agents-${theme}-empty`);
      await prompt.fill("Fix the invite links\nand add a test");
      await expect(
        card.getByRole("button", { name: "Start run" })
      ).toBeEnabled();
      await prompt.focus();
      await shot(page, `agents-${theme}-draft`);
    });
  });
}

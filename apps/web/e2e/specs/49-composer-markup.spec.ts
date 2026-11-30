import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const PASTED = [
  "Quick call on *Yjs* for @Maya:",
  "```",
  "Two options:",
  "(a) keep it",
  "```",
  "_Leaning (a)_, see [the doc](https://example.com/plan) ~not this~ `bun x`",
].join("\n");

const BOLD_WEIGHT = /^[6-9]00$/;

test.use({
  storageState: CHAT_STATE,
  permissions: ["clipboard-read", "clipboard-write"],
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const openChannel = async (page: Page, name: string) => {
  await openChat(page);
  await sidebarLink(page, name).click();
  const input = composer(page, `Message #${name}`);
  await expect(input).toBeVisible();
  return input;
};

test("typed Slack markup formats as you type", async ({ page }, testInfo) => {
  const input = await openChannel(page, "customers");
  await input.click();
  await page.keyboard.type("ship *today* with _care_ and ~drama~ in `main` ");
  await expect(input.locator("b")).toHaveText("today");
  await expect(input.locator("i")).toHaveText("care");
  await expect(input.locator("s")).toHaveText("drama");
  await expect(input.locator("code")).toHaveText("main");
  await expect(input).not.toContainText("*");
  await page.screenshot({ path: testInfo.outputPath("typed-markup.png") });
});

test("typed fences and quotes start a block in an empty composer", async ({
  page,
}) => {
  const input = await openChannel(page, "customers");
  await input.click();
  await page.keyboard.type("```npm run dev");
  await expect(input.locator("pre")).toHaveText("npm run dev");
  await input.press("ControlOrMeta+A");
  await input.press("Backspace");
  await page.keyboard.type("> worth a look");
  await expect(input.locator("blockquote")).toHaveText("worth a look");
});

test("typed fence opens a Slack-style code block", async ({
  page,
}, testInfo) => {
  const input = await openChannel(page, "customers");
  const placeholder = input
    .locator("..")
    .getByText("Message #customers", { exact: true });
  await input.click();
  await expect(placeholder).toBeVisible();
  await page.keyboard.type("```");
  const block = input.locator("pre");
  await expect(block).toBeVisible();
  await expect(placeholder).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath("empty-code-block.png") });

  await page.keyboard.press("Backspace");
  await expect(block).toHaveCount(0);
  await expect(placeholder).toBeVisible();

  await page.keyboard.type("```const a = 1");
  await page.keyboard.press("Enter");
  await page.keyboard.type("const b = 2");
  await expect(block).toHaveText("const a = 1\nconst b = 2", {
    useInnerText: true,
  });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("after the block");
  await expect(block).toHaveText("const a = 1\nconst b = 2", {
    useInnerText: true,
  });
  await expect(input).toContainText("after the block");
  await page.screenshot({ path: testInfo.outputPath("typed-code-block.png") });

  await block.click();
  await page.keyboard.press("Shift+Enter");
  const sent = message(page, "after the block");
  await expect(sent.locator("pre")).toContainText("const b = 2");
  await expect(input.locator("pre")).toHaveCount(0);
});

test("pasted markdown lands formatted and sends formatted", async ({
  page,
}, testInfo) => {
  const input = await openChannel(page, "customers");
  await input.click();
  await page.evaluate((text) => navigator.clipboard.writeText(text), PASTED);
  await page.keyboard.press("ControlOrMeta+V");
  await expect(input.locator("b")).toHaveText("Yjs");
  await expect(input.locator("pre")).toHaveText("Two options:\n(a) keep it");
  await expect(input.locator("i")).toHaveText("Leaning (a)");
  await expect(input.locator("s")).toHaveText("not this");
  await expect(input.locator("code")).toHaveText("bun x");
  await expect(input.getByRole("link", { name: "the doc" })).toBeVisible();
  await expect(
    input.locator("[data-token=MemberMention][data-value=U0MAYA]")
  ).toHaveText("@Maya Chen");
  await expect(input).not.toContainText("```");
  await page.screenshot({ path: testInfo.outputPath("pasted-markup.png") });
  await page.keyboard.press("Enter");
  const sent = message(page, "Two options:");
  await expect(sent.getByRole("link", { name: "the doc" })).toBeVisible();
  await expect(sent).not.toContainText("```");
  await expect(sent).not.toContainText("*Yjs*");
  await expect(sent.getByText("Yjs", { exact: true })).toHaveCSS(
    "font-weight",
    BOLD_WEIGHT
  );
  await page.screenshot({ path: testInfo.outputPath("sent-markup.png") });
});

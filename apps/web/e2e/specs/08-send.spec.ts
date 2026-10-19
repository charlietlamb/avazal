import { expect, type Page, test } from "@playwright/test";
import { openTab, openThread, sentThreadId } from "../support";

const REPLY_LINES = [
  "Hi Daniel,",
  "",
  "Two changes:",
  "- 6 months with a 6 month extension",
  "- data stays in the EU",
  "",
  "",
  "Thanks,",
  "Charlie",
];

const COMPOSE_LINES = [
  "Hey Sam,",
  "",
  "Agenda for Thursday:",
  "    09:00  Metrics",
  "    09:30  Product",
  "",
  "Can you make either slot?",
];

const typeLines = async (page: Page, lines: readonly string[]) => {
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      await page.keyboard.press("Shift+Enter");
    }
    if (line !== "") {
      await page.keyboard.insertText(line);
    }
  }
};

const SIGNATURE = "Charlie Lamb\nAvazal Test";

const expectSentBody = async (page: Page, lines: readonly string[]) => {
  const sent = page
    .getByTestId("message-plain")
    .filter({ hasText: lines[0] ?? "" })
    .last();
  await expect(sent).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(() => sent.getByTestId("message-text").innerText(), {
      timeout: 20_000,
    })
    .toBe(lines.join("\n"));
  await expect(sent.getByTestId("message-signature")).toHaveText(SIGNATURE);
};

test("an edited reply is sent and shown with the same line breaks", async ({
  page,
}) => {
  await openThread(page, "needs_reply", "Pilot contract redlines");
  const editor = page.getByRole("textbox", { name: "Draft reply" });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await typeLines(page, REPLY_LINES);
  await expect(editor).toHaveText(REPLY_LINES.join("\n"));
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expectSentBody(page, REPLY_LINES);
  await page.reload();
  await expectSentBody(page, REPLY_LINES);
});

test("a composed message is sent through the sandbox with its line breaks", async ({
  page,
}) => {
  const subject = `Thursday agenda ${Date.now()}`;
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
  await page
    .getByRole("textbox", { name: "Message" })
    .fill(COMPOSE_LINES.join("\n"));
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Sent to sam")).toBeVisible({ timeout: 20_000 });
  const threadId = await sentThreadId(subject);
  expect(threadId).toBeDefined();
  await page.goto(`/inbox?tab=other&thread=${threadId}`, {
    waitUntil: "commit",
  });
  await expect(page.locator("article h1")).toContainText(subject);
  await expectSentBody(page, COMPOSE_LINES);
});

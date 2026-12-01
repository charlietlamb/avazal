import { expect, test } from "@playwright/test";
import { outboxMessages, sentMessages } from "../sealed-rows";
import { openTab, sendButton } from "../support";

const MB = 1024 * 1024;
const UPLOAD_PUT = /\/v1\/mail\/attachments\/att_[0-9a-z]+\/content\?grant=/;
const UPLOADING = /^[\d.]+(?: [KMG]?B)? of 3 MB$/;
const DECK_SIZE = 3 * MB;

const sentRows = async (subject: string) => ({
  outbox: (await outboxMessages(subject)).map(({ status, message }) => ({
    status,
    attachments: message.attachments.map(({ key, ...rest }) => ({
      ...rest,
      organizationKey: key.startsWith("org/"),
    })),
  })),
  contentTypes: (await sentMessages(subject)).map(
    ({ headers }) => (headers["content-type"] ?? "").split(";")[0]
  ),
});

test("attaches with progress, removes, blocks an oversized file, and sends the attachment", async ({
  page,
}) => {
  const subject = `Board pack ${Date.now()}`;
  await page.route(UPLOAD_PUT, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("Subject").fill(subject);
  await page.getByRole("textbox", { name: "Message" }).fill("Deck attached.");
  const files = page.locator("input[type=file]");
  const chips = page.getByRole("list", { name: "Attachments" });

  await files.setInputFiles({
    name: "board-pack.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(DECK_SIZE, 7),
  });
  const deck = chips
    .getByRole("listitem")
    .filter({ hasText: "board-pack.pdf" });
  await expect(deck.getByText(UPLOADING)).toBeVisible();
  await expect(deck.getByText("3 MB", { exact: true })).toBeVisible({
    timeout: 20_000,
  });

  await files.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("scratch notes"),
  });
  const notes = chips.getByRole("listitem").filter({ hasText: "notes.txt" });
  await expect(notes.getByText("13 B", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Remove notes.txt" }).click();
  await expect(notes).toHaveCount(0);

  await files.setInputFiles({
    name: "walkthrough.mov",
    mimeType: "video/quicktime",
    buffer: Buffer.alloc(31 * MB),
  });
  const video = chips
    .getByRole("listitem")
    .filter({ hasText: "walkthrough.mov" });
  await expect(video).toContainText("31 MB is over the 25 MB limit");
  await page.getByRole("button", { name: "Remove walkthrough.mov" }).click();
  await expect(video).toHaveCount(0);

  await sendButton(page).click();
  await expect(page.getByText("Sent to sam")).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(() => sentRows(subject), { timeout: 20_000 })
    .toEqual({
      outbox: [
        {
          status: "sent",
          attachments: [
            {
              filename: "board-pack.pdf",
              contentType: "application/pdf",
              size: DECK_SIZE,
              organizationKey: true,
            },
          ],
        },
      ],
      contentTypes: ["multipart/mixed"],
    });
});

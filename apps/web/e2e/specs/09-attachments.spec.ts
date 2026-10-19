import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { openTab } from "../support";

const MB = 1024 * 1024;
const BUCKET_PUT = /\/org\/[^/]+\/att_[0-9a-z]+\?/;
const PERCENT = /^\d+%$/;
const DECK_SIZE = 3 * MB;

const sentRows = async (subject: string) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const outbox = await client.query<{
      status: string;
      attachments: unknown;
    }>(
      "SELECT status, message->'attachments' AS attachments FROM mail_outbox WHERE message->>'subject' = $1",
      [subject]
    );
    const messages = await client.query<{ content_type: string }>(
      "SELECT headers->>'content-type' AS content_type FROM mail_messages WHERE subject = $1 AND 'SENT' = ANY(provider_labels)",
      [subject]
    );
    return {
      outbox: outbox.rows.map(({ status, attachments }) => ({
        status,
        attachments: (
          attachments as {
            filename: string;
            contentType: string;
            size: number;
            key: string;
          }[]
        ).map(({ key, ...rest }) => ({
          ...rest,
          organizationKey: key.startsWith("org/"),
        })),
      })),
      contentTypes: messages.rows.map(
        ({ content_type }) => content_type.split(";")[0]
      ),
    };
  } finally {
    await client.end();
  }
};

test("attaches with progress, removes, blocks an oversized file, and sends the attachment", async ({
  page,
}) => {
  const subject = `Board pack ${Date.now()}`;
  await page.route(BUCKET_PUT, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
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
  await expect(deck.getByText(PERCENT)).toBeVisible();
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

  await page.getByRole("button", { name: "Send", exact: true }).click();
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

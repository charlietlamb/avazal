import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const STAMP = Date.now();
const PHOTO = `site-photo-${STAMP}.png`;
const NOTES = `site-notes-${STAMP}.txt`;
const EXTRA = `extra-${STAMP}.txt`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGOsiDrBgA0wYRUdtBIAQ+MBqvEZaQAAAAAASUVORK5CYII=",
  "base64"
);

const UPLOAD = /\/workspaces\/[^/]+\/files$/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const attachments = (page: Page) =>
  page.getByRole("list", { name: "Attachments" }).first();

const tile = (page: Page, name: string) =>
  attachments(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("button", { name, exact: true }),
    });

test("the composer previews an image, retries a failed file, removes one and sends the rest", async ({
  page,
}) => {
  await openChat(page);
  let failNext = true;
  await page.route(
    (url) => UPLOAD.test(url.pathname),
    async (route) => {
      const body = route.request().postDataBuffer();
      const notes = body?.includes(NOTES) ?? false;
      if (route.request().method() === "POST" && notes && failNext) {
        failNext = false;
        await route.fulfill({ status: 500, body: "{}" });
        return;
      }
      await route.fallback();
    }
  );
  await sidebarLink(page, "eng").click();
  const box = composer(page, "Message #eng");
  await box.click();
  const input = page.locator("input[type=file]").first();
  await input.setInputFiles([
    { name: PHOTO, mimeType: "image/png", buffer: PNG },
    { name: NOTES, mimeType: "text/plain", buffer: Buffer.from("notes") },
  ]);

  const photo = tile(page, PHOTO);
  await expect(photo.locator("img")).toBeVisible({ timeout: 20_000 });
  expect(await photo.boundingBox()).toMatchObject({ width: 48, height: 48 });

  const notes = tile(page, NOTES);
  await expect(notes).toContainText("Upload failed", { timeout: 20_000 });
  await expect(page.getByText("Retry or remove 1 file")).toBeVisible();
  const send = page.getByRole("button", { name: "Send", exact: true }).first();
  await expect(send).toBeDisabled();
  const row = attachments(page).locator("xpath=../..");
  expect((await row.boundingBox())?.height).toBe(52);

  await notes.getByRole("button", { name: "Retry" }).click();
  await expect(notes).toContainText("TXT · 5 B", { timeout: 20_000 });
  await expect(page.getByText("Retry or remove 1 file")).toHaveCount(0);

  await input.setInputFiles({
    name: EXTRA,
    mimeType: "text/plain",
    buffer: Buffer.from("extra"),
  });
  const extra = tile(page, EXTRA);
  await expect(extra).toContainText("TXT", { timeout: 20_000 });
  await extra.getByRole("button", { name: EXTRA, exact: true }).focus();
  await page.keyboard.press("Backspace");
  await expect(extra).toHaveCount(0);
  await tile(page, NOTES).hover();
  await page.getByRole("button", { name: `Remove ${NOTES}` }).click();
  await expect(tile(page, NOTES)).toHaveCount(0);

  const text = `Site walk ${STAMP}`;
  await box.click();
  await box.pressSequentially(text);
  await expect(send).toBeEnabled();
  await box.press("Enter");
  const sent = message(page, text);
  await expect(sent.getByRole("img").first()).toBeVisible({ timeout: 30_000 });
  await expect(sent).not.toContainText(NOTES);
  await expect(attachments(page).getByRole("listitem")).toHaveCount(0);
});

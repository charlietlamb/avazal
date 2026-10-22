import { expect, type Page, test } from "@playwright/test";
import { openTab, outboxRows, sendButton, toasts } from "../support";

const SENDING_TO_SAM = /^Sending to (sam|Sam Patel)…/;
const SENT_TO_SAM = /^Sent to (sam|Sam Patel)/;
const BODY = "Hey Sam,\n\nCan we move the review to Friday?";

const startCompose = async (page: Page, subject: string) => {
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("Add a subject").fill(subject);
  await page.getByRole("textbox", { name: "Message" }).fill(BODY);
};

test("a composed send shows Undo with Z, z reopens the draft, and sending again goes out", async ({
  page,
}) => {
  const subject = `Review move ${Date.now()}`;
  await startCompose(page, subject);
  await sendButton(page).click();

  const sending = toasts(page).filter({ hasText: SENDING_TO_SAM });
  await expect(sending).toBeVisible();
  const undo = sending.getByRole("button", { name: "Undo" });
  await expect(undo).toBeVisible();
  await expect(undo.locator("kbd")).toHaveText("Z");
  await page.keyboard.press("z");

  await expect(page.getByPlaceholder("Add a subject")).toHaveValue(subject);
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
    BODY
  );
  await sendButton(page).click();
  await expect(toasts(page).filter({ hasText: SENT_TO_SAM })).toBeVisible({
    timeout: 20_000,
  });

  await expect
    .poll(async () =>
      (await outboxRows(subject)).map(({ status, attempts }) => ({
        status,
        attempts,
      }))
    )
    .toEqual([
      { status: "cancelled", attempts: 0 },
      { status: "sent", attempts: 1 },
    ]);
});

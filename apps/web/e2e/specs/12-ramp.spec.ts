import { expect, type Page, test } from "@playwright/test";
import { openTab } from "../support";

const DAILY_NEW_CONTACTS = 3;
const SENT = /^Sent to lead/;
const PAST_PACE = `past this week's warm-up pace of ${DAILY_NEW_CONTACTS}. It still sends now.`;
const WEEK_ONE = /^Week 1 of 6\. Rises to \d+ a day on /;

const composeToNewContact = async (page: Page, index: number) => {
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill(`lead${index}.${Date.now()}@example.com`);
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(`Intro ${index}`);
  await page.getByRole("textbox", { name: "Message" }).fill("Hello.");
};

const send = async (page: Page) => {
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText(SENT).first()).toBeVisible({ timeout: 20_000 });
};

test("With warm-up on, past the day's pace the composer says so before Send, and Send still sends now", async ({
  page,
}) => {
  await page.goto("/settings/sending-health");
  const notes = page
    .getByRole("region", { name: "avazal.test" })
    .getByRole("switch", { name: "Warm-up pace notes" });
  await expect(notes).not.toBeChecked();
  await notes.click();
  await expect(notes).toBeChecked();
  const warnings = page.getByRole("region", { name: "Before you send" });
  for (let index = 0; index < DAILY_NEW_CONTACTS; index += 1) {
    await composeToNewContact(page, index);
    await expect(warnings).toHaveCount(0);
    await send(page);
  }

  await composeToNewContact(page, DAILY_NEW_CONTACTS);
  await expect(warnings).toContainText(PAST_PACE);
  await send(page);
  await expect(page.getByRole("button", { name: "Send now" })).toHaveCount(0);

  await page.goto("/settings/sending-health");
  const warmUp = page
    .getByRole("region", { name: "avazal.test" })
    .getByRole("region", { name: "Warm-up" });
  await expect(warmUp.getByText("charlie@avazal.test")).toBeVisible();
  await expect(warmUp.getByText(WEEK_ONE)).toBeVisible();
  await expect(warmUp.getByText("New contacts today")).toBeVisible();
  await expect(
    warmUp.getByText(`of ${DAILY_NEW_CONTACTS}`, { exact: true })
  ).toBeVisible();
});

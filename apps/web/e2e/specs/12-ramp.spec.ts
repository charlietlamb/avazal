import { expect, type Page, test } from "@playwright/test";
import { openTab } from "../support";

const DAILY_NEW_CONTACTS = 3;
const SCHEDULED = /^Sends /;
const SEND_TOAST = /^(Sent to lead|Sends )/;

const sendToNewContact = async (page: Page, index: number) => {
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill(`lead${index}.${Date.now()}@example.com`);
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(`Intro ${index}`);
  await page.getByRole("textbox", { name: "Message" }).fill("Hello.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const toast = page.getByText(SEND_TOAST);
  await expect(toast.first()).toBeVisible({ timeout: 20_000 });
  return (await toast.first().innerText()).trim();
};

test("Past the daily budget, a new contact is scheduled and Sending health shows the warm-up", async ({
  page,
}) => {
  const toasts: string[] = [];
  for (let index = 0; index <= DAILY_NEW_CONTACTS; index += 1) {
    const toast = await sendToNewContact(page, index);
    toasts.push(toast);
    if (SCHEDULED.test(toast)) {
      break;
    }
  }
  expect(toasts.some((toast) => SCHEDULED.test(toast))).toBe(true);
  expect(toasts.at(-1)).toMatch(SCHEDULED);

  await page.goto("/settings/sending-health");
  const warmUp = page.getByText("Warm-up for charlie@avazal.test");
  await expect(warmUp).toBeVisible();
  await expect(
    page.getByText(
      `Week 1 of 6, ${DAILY_NEW_CONTACTS} of ${DAILY_NEW_CONTACTS} new contacts today.`,
      { exact: false }
    )
  ).toBeVisible();
  await expect(
    page.getByText("Next free slot for a new contact:")
  ).toBeVisible();
});

import { expect, type Page, test } from "@playwright/test";
import { openTab } from "../support";

const DAILY_NEW_CONTACTS = 3;
const SCHEDULED = /^Sends /;
const SENT = /^Sent to lead/;
const SEND_TOAST = /^(Sent to lead|Sends )/;
const WEEK_ONE = /^Week 1 of 6\. Rises to \d+ a day on /;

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

test("With warm-up on, past the daily budget a new contact is scheduled, Send now sends it, and Sending health shows the warm-up", async ({
  page,
}) => {
  await page.goto("/settings/sending-health");
  const pace = page
    .getByRole("region", { name: "avazal.test" })
    .getByRole("switch", { name: "Pace mail to new contacts" });
  await expect(pace).not.toBeChecked();
  await pace.click();
  await expect(pace).toBeChecked();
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
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText(SENT)).toBeVisible({ timeout: 20_000 });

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

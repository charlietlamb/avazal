import { expect, type Page, test } from "@playwright/test";
import { openTab } from "../support";

const SENT_TIMEOUT = 20_000;

const compose = async (page: Page, to: string, subject: string) => {
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const field = page.getByLabel("To", { exact: true });
  await field.fill(to);
  await field.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
  await page.getByRole("textbox", { name: "Message" }).fill("Quick note.");
};

const send = (page: Page) =>
  page.getByRole("button", { name: "Send", exact: true }).click();

test("A subject that fakes a reply warns inline and sends on the second try", async ({
  page,
}) => {
  await compose(page, "sam@avazal.com", `Re: our call ${Date.now()}`);
  await send(page);
  const warnings = page.getByRole("region", { name: "Before you send" });
  await expect(warnings).toContainText(
    "The subject starts like a reply, but this is a new conversation."
  );
  await expect(page.getByText("Sent to sam")).toHaveCount(0);
  await send(page);
  await expect(page.getByText("Sent to sam")).toBeVisible({
    timeout: SENT_TIMEOUT,
  });
});

test("A domain that can't receive mail asks to confirm and sends anyway", async ({
  page,
}) => {
  await compose(page, "lee@nowhere.invalid", `Hello ${Date.now()}`);
  await send(page);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("This email might not arrive");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
  await send(page);
  await expect(dialog).toContainText(
    "nowhere.invalid can't receive mail. Check the address for typos."
  );
  await dialog.getByRole("button", { name: "Send anyway" }).click();
  await expect(page.getByText("Sent to lee")).toBeVisible({
    timeout: SENT_TIMEOUT,
  });
});

test("A recipient that bounced is refused with the reason", async ({
  page,
}) => {
  await compose(page, "priya@northwind-old.example", `Hi ${Date.now()}`);
  await send(page);
  await expect(
    page.getByText(
      "priya@northwind-old.example bounced before because the address doesn't exist. Remove it to send."
    )
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

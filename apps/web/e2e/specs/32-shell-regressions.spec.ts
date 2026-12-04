import { expect, test } from "@playwright/test";

test("mail remains interactive after a cold load and reload without hydration errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto("/w/inbox?tab=needs_reply");
    await expect(page.locator("[data-thread]").first()).toBeVisible();
    await page.getByRole("button", { name: "New email", exact: true }).click();
    await expect(page.getByLabel("To", { exact: true })).toBeFocused();
    await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

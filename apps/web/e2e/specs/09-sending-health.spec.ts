import { expect, test } from "@playwright/test";

test("Sending health shows the test domain's missing records with the fix to publish", async ({
  page,
}) => {
  await page.goto("/settings/sending-health");
  const domain = page.getByRole("region", { name: "avazal.test" });
  await expect(
    domain.getByRole("heading", { name: "avazal.test" })
  ).toBeVisible();
  await expect(domain.getByText("Needs action").first()).toBeVisible();
  await expect(
    domain.getByText("google._domainkey.avazal.test").first()
  ).toBeVisible();
  await expect(
    domain.getByText("v=spf1 include:_spf.google.com ~all")
  ).toBeVisible();

  await domain.getByRole("button", { name: "Check again" }).click();
  await expect(domain.getByText("Checked just now.")).toBeVisible();
});

test("Connected accounts offers DKIM setup once and remembers Not now", async ({
  page,
}) => {
  await page.goto("/settings/mailboxes");
  const card = page.getByRole("region", {
    name: "Set up DKIM for avazal.test",
  });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Not now" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("main").getByText("charlie@avazal.test")
  ).toBeVisible();
  await expect(card).toHaveCount(0);
});

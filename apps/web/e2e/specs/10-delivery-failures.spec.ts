import { expect, test } from "@playwright/test";
import { openThread } from "../support";

const SENDING_HEALTH_URL = /\/settings\/sending-health$/;

test("A bounced send stays in Waiting and says why it was not delivered", async ({
  page,
}) => {
  await openThread(page, "waiting", "Catching up after the offsite");
  const notes = page.getByRole("list", { name: "Delivery problems" });
  await expect(notes).toHaveText(
    "Not delivered to priya@northwind-old.example. The address doesn't exist (5.1.1). Sending health"
  );
  await notes.getByRole("link", { name: "Sending health" }).click();
  await expect(page).toHaveURL(SENDING_HEALTH_URL);
});

test("A recent policy rejection shows in the status line until reviewed", async ({
  page,
}) => {
  await page.goto("/inbox?tab=needs_reply");
  const status = page.getByRole("status").filter({
    hasText: "Some mail was rejected",
  });
  await expect(status).toBeVisible();
  await status.getByText("Review").click();
  const policy = page
    .getByRole("region", { name: "avazal.test" })
    .getByText("Policy rejections");
  await expect(policy).toBeVisible();
  await expect(
    page.getByText(
      "contoso.example: 1 × 5.7.515 Rejected as suspected spam because your domain doesn't meet Outlook's authentication requirements"
    )
  ).toBeVisible();
  await page.goto("/inbox?tab=needs_reply");
  await expect(page.locator("[data-thread]").first()).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Some mail was rejected" })
  ).toHaveCount(0);
});

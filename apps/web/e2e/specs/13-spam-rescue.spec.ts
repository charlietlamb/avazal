import { expect, test } from "@playwright/test";
import { openTab, threadRow } from "../support";

const RESCUE_LINK = /^Possibly not spam/;

test("A contact's message filed as spam can be moved back to the inbox", async ({
  page,
}) => {
  await openTab(page, "needs_reply");
  const rescueLink = page
    .locator("[data-sidebar=sidebar]")
    .getByRole("link")
    .filter({ hasText: RESCUE_LINK });
  await expect(rescueLink).toHaveText("Possibly not spam1");
  await rescueLink.click();
  await threadRow(page, "Updated term sheet").click();
  const notice = page.getByRole("region", { name: "Possibly not spam" });
  await expect(notice).toHaveText(
    "Gmail put this in spam, but you've written to maya@northwind.vc before.Not spam"
  );
  await notice.getByRole("button", { name: "Not spam" }).click();
  await expect(page.locator("article h1")).toHaveCount(0);
  await expect(threadRow(page, "Updated term sheet")).toHaveCount(0);
  await expect(rescueLink).toHaveCount(0);
  await expect(
    page.getByText("Nothing from your contacts in spam")
  ).toHaveCount(2);
  await expect(page.getByText("No drafts")).toHaveCount(0);
  await expect(page.locator("[data-thread]")).toHaveCount(0);
});

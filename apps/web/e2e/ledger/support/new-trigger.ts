import type { Page } from "@playwright/test";

export const fillNewTrigger = async (page: Page) => {
  await page.getByLabel("Trigger name").fill("Deploy failure triage");
  await page
    .getByLabel("Instructions")
    .fill(
      "When a production deploy fails, find the commit that most likely broke it and DM me a short fix plan with links to both."
    );
  await page.getByLabel("Trigger events").click();
  await page.getByRole("option", { name: "Check run failed" }).click();
  await page.getByRole("option", { name: "Deploy failed" }).click();
};

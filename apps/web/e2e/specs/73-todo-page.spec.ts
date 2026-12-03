import { expect, type Page, test } from "@playwright/test";

const PAGE =
  "/dev/chat?conversation=chcv_c0design&panel=list:F0LAUNCHLIST&item=F0LAUNCHLIST:Rec0CREDIT&full=true";
const TITLE = "Credit balance on pilot dashboard";
const BRIEF = "Pilot dashboard reads the reset interval from Stripe.";
const PREPAID = "Prepaid plans should read it from the plan instead.";
const MAYA_EDIT = /Maya Chen\s*edited\s*Context/;
const CHARLIE_EDIT = /Charlie Lamb\s*edited\s*Context/;

const activity = (page: Page) =>
  page.locator("[data-design=todo-page-activity]");

test.use({ viewport: { width: 1525, height: 1000 } });

for (const theme of ["light", "dark"] as const) {
  test(`the to-do page shows activity and changes · ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await page.goto(PAGE);
    const section = activity(page);
    await expect(section).toBeVisible();
    await expect(page.locator("[data-design=todo-page-title]")).toHaveText(
      TITLE
    );
    await expect(section.getByRole("tab")).toHaveText(["Activity", "Changes"]);
    await expect(
      page.locator("[data-design=todo-page-properties] dt").first()
    ).toHaveText("Status");

    const days = section.locator("[data-design=todo-page-timeline] h3");
    await expect(days).toHaveText([
      "Saturday 17 October",
      "Yesterday",
      "Today",
    ]);
    await expect(section.locator("[data-design=todo-page-change]")).toHaveText([
      MAYA_EDIT,
      CHARLIE_EDIT,
    ]);
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`todo-page-activity-${theme}.png`),
    });

    await section.getByText("View diff").last().click();
    await expect(
      section.locator("[data-design=todo-page-changes]")
    ).toBeVisible();
    await expect(
      page.locator("[data-design=todo-page-description]")
    ).toHaveCount(0);
    await expect(page.locator("[data-design=todo-page-message]")).toHaveCount(
      0
    );
    await expect(page.getByText("Message", { exact: true })).toHaveCount(0);
    await expect(page.getByText(PREPAID)).toHaveCount(1);
    const diff = section.locator("[data-design=todo-page-diff]");
    await expect(diff).toHaveCount(1);
    await expect(diff).toContainText(`Before${BRIEF}`);
    await expect(diff).toContainText(PREPAID);
    await expect(
      section.getByText("History starts Sat 17 October.")
    ).toBeVisible();
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`todo-page-changes-${theme}.png`),
    });

    await section.getByRole("button", { name: "Hide diff" }).click();
    await expect(diff).toHaveCount(0);
    await section.getByRole("tab", { name: "Activity" }).click();
    await expect(
      page.locator("[data-design=todo-page-description]")
    ).toBeVisible();
    await expect(page.getByText(PREPAID)).toBeVisible();
  });
}

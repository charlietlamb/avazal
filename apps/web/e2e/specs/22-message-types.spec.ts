import { expect, type Page, test } from "@playwright/test";

const SCENE = "/dev/chat?state=types&conversation=chcv_c0types";
const HYDRATED_MS = 1000;
const ROWS_SHOWN = 6;
const ALL_ROWS = 10;
const FALLBACK = "can't show yet";
const MAYA_PROFILE = /profile=U0MAYA/;
const ANY_HREF = /./;

const openScene = async (page: Page) => {
  await page.goto(SCENE);
  await expect(
    page.locator("[data-message]", { hasText: "Refund request · Northwind" })
  ).toBeVisible();
  await page.waitForTimeout(HYDRATED_MS);
};

const message = (page: Page, text: string) =>
  page.locator("[data-message]", { hasText: text }).first();

test("known message types never fall back to the unknown block row", async ({
  page,
}) => {
  await openScene(page);
  for (const text of [
    "Weekly revenue · 19–25 Oct",
    "BIL-212 Hide proration for annual plans",
    "Heads up:",
    "MRR, last 12 weeks",
    "Top accounts by usage this week:",
    "Cycle 42 summary",
    "Walkthrough: new refund approvals",
    "October close checklist",
    "Refund policy sync",
    "Month-end checklist",
    "Expense request",
    "#418 Hide proration for annual plans",
    "BIL-221 Invoice PDF shows the wrong tax rate",
  ]) {
    const row = message(page, text);
    await expect(row).toBeVisible();
    await expect(row).not.toContainText(FALLBACK);
  }
  await expect(page.getByText(FALLBACK)).toHaveCount(1);
  await expect(message(page, "Task card")).toContainText(
    `A task card block Avazal ${FALLBACK}`
  );
});

test("a rich_text block mixed with other blocks keeps its own text in order", async ({
  page,
}) => {
  await openScene(page);
  const row = message(page, "Heads up:");
  await expect(row).toContainText(
    "Heads up: the October close starts Monday.Finance needs every open refund approved by Friday"
  );
  await expect(row.getByRole("button", { name: "Acknowledge" })).toBeVisible();
});

test("tables show six rows and expand inline", async ({ page }) => {
  await openScene(page);
  const table = page.locator("[data-block-table]");
  await expect(table.locator("tbody tr")).toHaveCount(ROWS_SHOWN);
  await expect(table).toContainText(`${ALL_ROWS} rows`);
  await expect(async () => {
    await table
      .getByRole("button", { name: `Show ${ALL_ROWS - ROWS_SHOWN} more` })
      .click();
    await expect(table.locator("tbody tr")).toHaveCount(ALL_ROWS, {
      timeout: HYDRATED_MS,
    });
  }).toPass();
  await expect(table).toContainText("Granite AI");
  await table.getByRole("button", { name: "Show less" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(ROWS_SHOWN);
});

test("code blocks are highlighted and copyable", async ({ page }) => {
  await openScene(page);
  const block = message(page, "The retry was swallowing").locator(
    "[data-code-block]"
  );
  await expect(block).toContainText("ts");
  await expect(block.locator("[data-tone=keyword]").first()).toHaveText(
    "const"
  );
  await expect(block.locator("[data-tone=string]").first()).toHaveText(
    '"200 millis"'
  );
  await expect(block.getByRole("button", { name: "Copy" })).toBeVisible();
});

test("the overflow menu opens with its options", async ({ page }) => {
  await openScene(page);
  const row = message(page, "Refund request · Northwind");
  await expect(async () => {
    await row.getByRole("button", { name: "More actions" }).first().click();
    await expect(
      page.getByRole("menuitem", { name: "Partial refund…" })
    ).toBeVisible({ timeout: HYDRATED_MS });
  }).toPass();
  await expect(
    page.getByRole("menuitem", { name: "Escalate to finance" })
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Open in Stripe" })
  ).toBeVisible();
});

test("a confirm object asks before the action runs", async ({ page }) => {
  await openScene(page);
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await message(page, "Refund request · Northwind")
      .getByRole("button", { name: "Deny" })
      .click();
    await expect(dialog).toBeVisible({ timeout: HYDRATED_MS });
  }).toPass();
  await expect(dialog).toContainText("Deny this refund?");
  await expect(dialog).toContainText(
    "Northwind Ltd gets an email that the refund was declined."
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("a running action dims its buttons and a failed one says so", async ({
  page,
}) => {
  await openScene(page);
  const deploy = message(page, "Deploy approval");
  await expect(async () => {
    await deploy.getByRole("button", { name: "Approve deploy" }).click();
    await expect(deploy.locator("[aria-busy=true]")).toHaveCount(1, {
      timeout: HYDRATED_MS,
    });
  }).toPass();
  await expect(deploy.getByRole("button", { name: "Reject" })).toBeDisabled();
  const overage = message(page, "Overage on Acme Corp");
  await overage.getByRole("button", { name: "Raise limit" }).click();
  await expect(overage).toContainText(
    "Autumn Billing didn't respond. Try again."
  );
});

test("mentions, author names and avatars link to profiles", async ({
  page,
}) => {
  await openScene(page);
  const row = message(page, "can you sanity check the refund flow");
  await expect(row.getByRole("link", { name: "@Maya Chen" })).toHaveAttribute(
    "href",
    MAYA_PROFILE
  );
  await expect(row.locator("[data-member-link=U0DANIEL]")).toHaveCount(2);
  await expect(
    row.getByRole("link", { name: "#billing-approvals" })
  ).toBeVisible();
  await expect(row.getByRole("button", { name: "@design-team" })).toBeVisible();
  await expect(row.getByText("@here")).not.toHaveAttribute("href", ANY_HREF);
});

const MEDIA_MIN_PX = 64;

const mediaBoxes = async (page: Page, state: "types" | "image-error") => {
  await page.goto(`/dev/chat?state=${state}&conversation=chcv_c0types`);
  await expect(
    page.locator("[data-message]", { hasText: "Refund request · Northwind" })
  ).toBeVisible();
  for (const row of await page.locator("[data-message]").all()) {
    await row.scrollIntoViewIfNeeded();
  }
  await page.waitForTimeout(HYDRATED_MS);
  if (state === "image-error") {
    await expect
      .poll(() =>
        page
          .locator("[data-message] img")
          .evaluateAll(
            (images, min) =>
              images.filter(
                (image) => image.getBoundingClientRect().width >= min
              ).length,
            MEDIA_MIN_PX
          )
      )
      .toBe(0);
  }
  return page
    .locator("[data-message] img, [data-message] [data-image-unavailable]")
    .evaluateAll(
      (elements, min) =>
        elements
          .map((element) => {
            const box = element.getBoundingClientRect();
            return {
              unavailable: element.hasAttribute("data-image-unavailable"),
              size: `${Math.round(box.width)}x${Math.round(box.height)}`,
              width: box.width,
            };
          })
          .filter((entry) => entry.width >= min)
          .map(({ size, unavailable }) => ({ size, unavailable })),
      MEDIA_MIN_PX
    );
};

test("a failed image retries quietly, keeps its reserved box and then says it is unavailable", async ({
  page,
}) => {
  const loaded = await mediaBoxes(page, "types");
  const failed = await mediaBoxes(page, "image-error");
  expect(loaded.length, "media in the fixture").toBeGreaterThan(3);
  expect(loaded.every((entry) => !entry.unavailable)).toBe(true);
  expect(failed.map((entry) => entry.size)).toEqual(
    loaded.map((entry) => entry.size)
  );
  expect(failed.every((entry) => entry.unavailable)).toBe(true);
  await expect(page.getByText("Image unavailable").first()).toBeVisible();
  const retry = page.getByRole("button", { name: "Try again" }).first();
  await retry.click();
  await expect(page.getByText("Image unavailable").first()).toBeVisible();
});

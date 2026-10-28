import { expect } from "@playwright/test";
import { test } from "../design-test";

const MESSAGE_PARAM = /message=/;

for (const theme of ["light", "dark"] as const) {
  test(`branded links and shared preview · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    const share = page
      .getByRole("article")
      .filter({ hasText: "Good talk on usage pricing" });
    await expect(share).toBeVisible();
    await share.scrollIntoViewIfNeeded();
    await expect(share).not.toContainText("slack.com/archives");
    await expect(share).not.toContainText("<@U0CHARLIE>");
    await expect(
      share.getByRole("link", { name: "View message", exact: true })
    ).toHaveCount(1);
    await expect(
      share
        .getByRole("link", { name: "View message", exact: true })
        .locator("svg")
    ).toHaveCount(1);
    await expect(share).toContainText("@Charlie");
    await page.screenshot({ path: info.outputPath(`share-${theme}.png`) });
    const avazal = page
      .locator('a[href^="/chat?"]')
      .filter({ hasText: "Message in #design" });
    await expect(avazal).toHaveCount(1);
    await expect(avazal.locator("svg")).toHaveCount(1);
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`a linked historical message is centered without a navigation banner · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    const first = page.locator("[data-message]").first();
    await expect(first).toBeAttached();
    const id = await first.getAttribute("data-message");
    await page.goto(
      `/dev/chat?conversation=chcv_c0types&state=design&message=${id}`
    );
    const target = page.locator("[data-linked-message]");
    await expect(target).toHaveAttribute("data-message", id ?? "");
    await expect(target).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`linked-${theme}.png`) });
    await expect(page.getByText("Viewing a linked message")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Back to latest messages" })
    ).toHaveCount(0);
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    await expect(page).not.toHaveURL(MESSAGE_PARAM);
    await expect(page.locator("[data-linked-message]")).toHaveCount(0);
  });
}

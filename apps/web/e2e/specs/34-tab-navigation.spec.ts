import { expect, test } from "@playwright/test";
import { openChat } from "../chat";

const DRAFTS = /folder=drafts/;
const CHAT = /\/w\/chat/;
const SECOND_THREAD = /thread=thr_design_daniel/;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "avazalDesktop", {
      value: { invoke: () => Promise.resolve(), on: () => () => undefined },
    });
  });
});

test("Command-W selects the next mail tab instead of returning to the inbox", async ({
  page,
}) => {
  await page.goto(
    "/dev/mail?state=design&scene=many-tabs&thread=thr_design_maya"
  );
  await expect(
    page.locator('[data-tab-id="thr_design_daniel"]')
  ).toBeAttached();
  await page.keyboard.press("Meta+w");
  await expect(page).toHaveURL(SECOND_THREAD);
  await expect(page.locator('[data-tab-id="thr_design_maya"]')).toHaveCount(0);
});

for (const method of ["keyboard", "button"]) {
  test(`closing chat with the ${method} opens the next mail tab`, async ({
    page,
  }) => {
    await openChat(page);
    await page
      .locator('[data-design="chat-sidebar"]')
      .getByText("design", { exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Close design", exact: true })
    ).toBeVisible();
    await page.evaluate(() => {
      const tabs = JSON.parse(localStorage.getItem("avazal:tabs:v1") ?? "[]");
      localStorage.setItem(
        "avazal:tabs:v1",
        JSON.stringify([...tabs, { id: "drafts", kind: "section" }])
      );
    });
    await page.reload();
    const close = page.getByRole("button", {
      name: "Close design",
      exact: true,
    });
    await expect(close).toBeVisible();
    if (method === "keyboard") {
      await page.keyboard.press("Meta+w");
    } else {
      await close.click();
    }
    await expect(page).not.toHaveURL(CHAT);
    await expect(page).toHaveURL(DRAFTS);
    await expect(close).toHaveCount(0);
    await expect(
      page.locator('[data-tab-id="drafts"] [aria-current="page"]')
    ).toBeVisible();
    await page.keyboard.press("Meta+w");
    await expect(page.locator('[data-tab-id="drafts"]')).toHaveCount(0);
    await expect(page).not.toHaveURL(DRAFTS);
    await expect(
      page.locator('[data-tab-id] [aria-current="page"]')
    ).toHaveCount(1);
  });
}

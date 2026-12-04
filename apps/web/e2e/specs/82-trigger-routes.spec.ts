import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { pickWhen } from "../trigger-seed";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");

const editor = (page: Page) => page.locator('[data-design="trigger-editor"]');

const SLACK_ROW = /^Slack/;

const OPEN_MENU = '[role="menu"]:not([data-closed])';

const openRoutes = async (page: Page) => {
  await editor(page).getByText("+ route").click();
  const menu = page.locator(OPEN_MENU);
  await menu.evaluate((element) =>
    Promise.allSettled(element.getAnimations().map(({ finished }) => finished))
  );
  return menu;
};

const firstChannel = async (page: Page) => {
  const menu = await openRoutes(page);
  const row = menu.getByRole("group").first();
  const label = await row.getAttribute("aria-label");
  await page.keyboard.press("Escape");
  return (label ?? "").replace("#", "");
};

for (const theme of ["light", "dark"] as const) {
  test(`route pills post, draft and swap modes on one channel · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/settings/triggers/new");
    const form = editor(page);
    await form.getByLabel("Name").fill("Bugs to the team");
    await pickWhen(page, ["Slack", "Messages", "Any message"], form);
    await expect(
      form.getByRole("button", { name: "Remove Drafts in the thread" })
    ).toBeVisible();

    const channel = await firstChannel(page);
    const menu = await openRoutes(page);
    await expect(
      menu.getByRole("menuitem", { name: "Drafts in the thread" })
    ).toBeVisible();
    await expect(
      menu.getByText("Draft waits for you to send. Post sends straight away.")
    ).toBeVisible();
    await page.screenshot({
      path: join(BOARD_SHOTS, `2MR-2-route-menu-${theme}.png`),
    });
    await menu.getByRole("menuitem", { name: `Post in #${channel}` }).click();
    await expect(
      form.getByRole("button", { name: `Remove Posts in #${channel}` })
    ).toBeVisible();

    await (await openRoutes(page))
      .getByRole("menuitem", { name: `Draft in #${channel}` })
      .click();
    await expect(
      form.getByRole("button", { name: `Remove Drafts in #${channel}` })
    ).toBeVisible();
    await expect(
      form.getByRole("button", { name: `Remove Posts in #${channel}` })
    ).toHaveCount(0);
    await page.screenshot({
      path: join(BOARD_SHOTS, `2MR-2-routes-${theme}.png`),
    });

    await form
      .getByRole("button", { name: `Remove Drafts in #${channel}` })
      .click();
    await expect(form.getByText(`Drafts in #${channel}`)).toHaveCount(0);
  });

  test(`SC-27 a schedule alone offers no thread and saves no Thread route · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/settings/triggers/new");
    await ensureFakeKey(page);
    await page.reload();
    const form = editor(page);
    await form.getByLabel("Name").fill("Weekly bugs");
    await form.getByLabel("Prompt").fill("Summarise this week's bugs.");
    await form.getByRole("button", { name: "Agent" }).click();
    await page.getByRole("menuitem", { name: "Scripted" }).first().click();
    await pickWhen(page, ["Slack", "Messages", "Any message"], form);
    const channel = await firstChannel(page);
    await (await openRoutes(page))
      .getByRole("menuitem", { name: `Post in #${channel}` })
      .click();
    await expect(form.getByText("Drafts in the thread")).toBeVisible();

    await pickWhen(page, ["Schedule", "Time", "9:00"], form);
    await form.locator('[data-design="when-chip"]').click();
    await page.getByRole("menuitem", { name: SLACK_ROW }).click();
    await page.getByRole("menuitem", { name: "Remove Slack trigger" }).click();
    while ((await page.getByRole("menu").count()) > 0) {
      await page.keyboard.press("Escape");
    }
    await expect(form.getByText("Drafts in the thread")).toHaveCount(0);
    const menu = await openRoutes(page);
    await expect(
      menu.getByRole("menuitem", { name: "Drafts in the thread" })
    ).toHaveCount(0);
    await page.screenshot({
      path: join(BOARD_SHOTS, `2MR-2-schedule-routes-${theme}.png`),
    });
    await page.keyboard.press("Escape");

    const saved = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/v1/triggers"
    );
    await form.getByRole("button", { name: "Save" }).click();
    const body: { routes: { _tag: string }[] } = (await saved).postDataJSON();
    expect(body.routes.map(({ _tag }) => _tag)).toEqual(["Channel"]);
  });
}

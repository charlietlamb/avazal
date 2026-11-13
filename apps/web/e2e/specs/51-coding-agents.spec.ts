import { expect, type Page, test } from "@playwright/test";

const SETTINGS_URL = /\/settings\/coding-agents$/;

const removeAllKeys = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/v1/agents/credentials", {
      credentials: "include",
    });
    const keys = (await response.json()) as { id: string; mine: boolean }[];
    for (const key of keys.filter(({ mine }) => mine)) {
      await fetch(`/v1/agents/credentials/${key.id}`, {
        method: "DELETE",
        credentials: "include",
      });
    }
  });

for (const theme of ["light", "dark"] as const) {
  test(`with no agent connected, New run points to Coding agents settings · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/agents");
    await removeAllKeys(page);
    await page.reload();

    const newRun = page
      .getByRole("list", { name: "Agents" })
      .getByRole("button", { name: "New run" });
    await expect(newRun).toBeDisabled();
    await page.keyboard.press("n");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`agents-empty-${theme}.png`),
    });

    await page.getByRole("link", { name: "Connect an agent" }).click();
    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(
      page.getByRole("heading", { name: "Coding agents" })
    ).toBeVisible();
    await expect(page.getByText("No coding agents yet")).toBeVisible();
    await expect(page.getByText("Identities", { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`settings-empty-${theme}.png`),
    });

    await page.getByRole("button", { name: "Connect agent" }).click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: "Connect Capy" })
    ).toBeVisible();
    await dialog.getByLabel("API key").fill("sk-ant-api03-e2e-placeholder");
    await expect(
      dialog.getByRole("heading", { name: "Connect Claude" })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`connect-claude-${theme}.png`),
    });

    await dialog.getByLabel("API key").fill("fake_e2e_key_1234");
    await dialog.getByRole("button", { name: "Connect" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("[data-credential]")).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath(`settings-connected-${theme}.png`),
    });

    await page.goto("/agents");
    await expect(newRun).toBeEnabled();
    await newRun.click();
    await expect(page.locator("#prompt")).toBeFocused();
    await removeAllKeys(page);
  });
}

import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";
import { expectHydrated } from "../hydration";

const CHAT = "/dev/chat?state=paper&conversation=chcv_c0design";

const STATES = {
  idle: { status: "idle" },
  downloading: { status: "downloading", version: "1.2.3", percent: 40 },
  ready: { status: "ready", version: "1.2.3" },
} as const;

const stubDesktop = (page: Page, status: keyof typeof STATES) =>
  page.addInitScript((initial) => {
    Object.defineProperty(window, "avazalDesktop", {
      value: {
        invoke: (channel: string) => {
          if (channel === "installUpdate") {
            document.documentElement.dataset.installed = "true";
          }
          return Promise.resolve();
        },
        on: (channel: string, listener: (state: unknown) => void) => {
          if (channel === "update") {
            listener(initial);
          }
          return () => undefined;
        },
      },
    });
  }, STATES[status]);

const updateButton = (page: Page) =>
  page.getByRole("button", { name: "Restart to update Avazal", exact: true });

for (const status of ["idle", "downloading"] as const) {
  test(`Titlebar shows no update action while ${status}`, async ({ page }) => {
    await stubDesktop(page, status);
    await page.goto(CHAT);
    await expectHydrated(
      page.getByRole("textbox", { name: "Message #design" })
    );
    await expect(updateButton(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Reload Avazal" })
    ).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`Ready desktop update is a brand button · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await stubDesktop(page, "ready");
    await page.goto(CHAT);
    const button = updateButton(page);
    await expectHydrated(button);
    await expect(button).toHaveText("Update");
    expect((await button.boundingBox())?.height).toBe(28);
    await page.screenshot({ path: `/tmp/update-button-${theme}.png` });
    await button.click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-installed",
      "true"
    );
  });
}

import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`Titlebar reload keeps the current page · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=paper&conversation=chcv_c0design");
    const button = page.getByRole("button", {
      name: "Reload Avazal",
      exact: true,
    });
    await expect
      .poll(
        () =>
          button.evaluate((element) =>
            Object.keys(element).some((key) => key.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    const url = page.url();
    const bounds = await button.boundingBox();
    expect(bounds?.width).toBe(28);
    expect(bounds?.height).toBe(28);
    await page.screenshot({ path: `/tmp/reload-button-${theme}.png` });
    await Promise.all([page.waitForEvent("load"), button.click()]);
    await expect(page).toHaveURL(url);
    await expect(button).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Message #design" })
    ).toBeVisible();
  });
}

test("Ready desktop update uses the existing install action", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "avazalDesktop", {
      value: {
        invoke: (channel: string) => {
          if (channel === "installUpdate") {
            document.documentElement.dataset.installed = "true";
          }
          return Promise.resolve();
        },
        on: (
          channel: string,
          listener: (state: { status: string; version: string }) => void
        ) => {
          if (channel === "update") {
            listener({ status: "ready", version: "1.2.3" });
          }
          return () => undefined;
        },
      },
    });
  });
  await page.goto("/dev/chat?state=paper&conversation=chcv_c0design");
  const button = page.getByRole("button", {
    name: "Restart to update Avazal",
    exact: true,
  });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.locator("html")).toHaveAttribute("data-installed", "true");
});

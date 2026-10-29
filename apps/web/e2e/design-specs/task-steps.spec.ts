import { expect } from "@playwright/test";
import { test } from "../design-test";

const READ = /Read index.ts/;
const COMMAND = /Run command/;

for (const theme of ["light", "dark"] as const) {
  test(`Tool steps preserve full details in compact disclosures · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const plan = page.locator("[data-plan]").first();
    const trigger = plan.getByRole("button").first();
    await expect
      .poll(
        () =>
          trigger.evaluate((el) =>
            Object.keys(el).some((key) => key.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    await trigger.click();
    const read = plan.getByRole("button", { name: READ });
    await expect(read).toBeVisible();
    expect((await read.boundingBox())?.height).toBe(30);
    await read.click();
    await expect(plan.locator("pre").first()).toContainText(
      "~/repos/project/apps/server/src/routes/index.ts"
    );
    const command = plan.getByRole("button", { name: COMMAND });
    expect((await command.boundingBox())?.height).toBe(30);
    await command.click();
    const code = plan.locator("pre").last();
    await expect(code).toContainText("packages/dependency/".repeat(30));
    expect((await code.boundingBox())?.height).toBeLessThanOrEqual(240);
    await command.hover();
    await page.screenshot({ path: `/tmp/task-steps-${theme}.png` });
    await page.setViewportSize({ width: 850, height: 900 });
    await expect(command).toBeVisible();
    expect((await command.boundingBox())?.height).toBe(30);
    expect(await plan.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0
    );
    await command.press("Enter");
    await expect(command).toHaveAttribute("aria-expanded", "false");
  });
}

import { expect } from "@playwright/test";
import { test } from "../design-test";

const PLAN = /Files: edited 2.*3 steps/;
const COMMAND = /inspect dependencies/;
for (const theme of ["light", "dark"] as const) {
  test(`agent worklog preserves structure without fallback prose · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 960, height: 800 });
    await page.goto("/dev/chat?conversation=chcv_c0types&state=design");
    const trigger = page.getByRole("button", { name: PLAN });
    await expect(trigger).toBeVisible();
    await expect
      .poll(
        () =>
          trigger.evaluate((element) =>
            Object.keys(element).some((key) => key.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    const message = page.getByRole("article").filter({ has: trigger });
    await expect(message).not.toContainText("✅ Read routes");
    await expect(message).not.toContainText("can't show yet");
    await expect(message).toContainText("(edited)");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`collapsed-${theme}.png`) });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const command = message.getByRole("button", { name: COMMAND });
    await expect(command).toBeVisible();
    await expect(command).toHaveAttribute("aria-expanded", "false");
    await command.click();
    await expect(
      message.getByText("Two files checked\nNo changes needed.", {
        exact: true,
      })
    ).toBeVisible();
    expect(await message.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true
    );
    await page.screenshot({ path: info.outputPath(`expanded-${theme}.png`) });
    await command.click();
    await expect(command).toHaveAttribute("aria-expanded", "false");
  });
}

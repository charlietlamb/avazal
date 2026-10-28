import { expect, test } from "@playwright/test";

const MESSAGE = /^Message /;

for (const theme of ["light", "dark"]) {
  for (const scene of ["new-message", "forward"]) {
    test(`${scene} names align beside their icons in ${theme}`, async ({
      page,
    }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await page.goto(
        `/dev/chat?state=design&conversation=chcv_c0design&dialog=${scene}`
      );
      const dialog = page.getByRole("dialog");
      if (scene === "new-message") {
        await dialog
          .getByRole("textbox", { name: "To", exact: true })
          .fill("a");
      }
      const options = dialog.getByRole("option");
      await expect(options.first()).toBeVisible();
      for (const option of await options.all()) {
        const gap = await option.evaluate((row) => {
          const icon = row.children.item(0);
          const label = row.children.item(1);
          if (icon === null || label === null) {
            throw new Error("Recipient row needs an icon and a label");
          }
          const text = document.createRange();
          text.selectNodeContents(label);
          return (
            text.getBoundingClientRect().left -
            icon.getBoundingClientRect().right
          );
        });
        expect(gap, await option.innerText()).toBeCloseTo(10, 1);
      }
      await dialog.screenshot({ path: test.info().outputPath("picker.png") });
      const input = dialog.getByRole("textbox", { name: "To", exact: true });
      if (scene === "new-message") {
        await input.press("ArrowDown");
        await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
        await input.press("Enter");
        await expect(
          dialog.getByRole("button", { name: MESSAGE })
        ).toBeEnabled();
      }
    });
  }
}

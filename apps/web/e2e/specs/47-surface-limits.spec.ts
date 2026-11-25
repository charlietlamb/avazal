import { expect, test } from "@playwright/test";

const FREE_DESIGN = "/dev/chat?state=cut&conversation=chcv_c0design";

test("a free Slack plan says why it cannot create a list or a second canvas", async ({
  page,
}) => {
  await page.goto(FREE_DESIGN);
  const composer = page.getByRole("textbox", { name: "Message #design" });
  await composer.click();
  await composer.pressSequentially("/canvas Launch retro");
  const create = page.getByRole("listbox", { name: "Create" });
  const canvas = create.getByRole("option", { name: "Canvas “Launch retro”" });
  const list = create.getByRole("option", { name: "List “Launch retro”" });
  await expect(canvas).toContainText(
    "Slack's free plan allows one canvas per channel"
  );
  await expect(list).toContainText("Lists need a paid Slack plan");
  await expect(canvas).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(composer).toHaveText("/canvas Launch retro");
  await expect(page.getByRole("tab", { name: "Launch retro" })).toHaveCount(0);
});

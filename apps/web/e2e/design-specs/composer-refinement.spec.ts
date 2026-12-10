import { expect } from "@playwright/test";
import { test } from "../design-test";
import { expectHydrated } from "../hydration";

const INSET = /inset/;
const SEND = /^Send/;
const SYSTEM_FONT = /-apple-system/;

const preview = "/dev/chat?conversation=chcv_c0design&composer=";

for (const theme of ["dark", "light"] as const) {
  test(`approved composer geometry and file order · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "platform", { value: "MacIntel" });
    });
    await page.goto(`${preview}files-ready`);
    const composer = page.locator("[data-composer]");
    await expect(
      composer.getByRole("button", { name: "Remove pilot-brief.pdf" })
    ).toBeVisible();
    await composer.evaluate((element) => {
      element.style.width = "620px";
    });
    await expect(
      composer.getByRole("button", { name: "Mention someone" })
    ).toHaveCount(0);
    const input = composer.getByRole("textbox");
    await expect(input).toBeFocused({ timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    const placeholder = composer.getByText("Add a message, if you like", {
      exact: true,
    });
    await expect(placeholder).toHaveCSS("font-family", SYSTEM_FONT);
    await expect(placeholder).toHaveCSS("font-size", "14px");
    await expect(placeholder).toHaveCSS("line-height", "20px");
    const chip = composer.locator("[data-file-chip]").first();
    const attach = composer.getByRole("button", {
      name: "Attach",
      exact: true,
    });
    const editorBox = await input.boundingBox();
    const chipBox = await chip.boundingBox();
    const toolbarBox = await attach.boundingBox();
    expect(editorBox).not.toBeNull();
    expect(chipBox).not.toBeNull();
    expect(toolbarBox).not.toBeNull();
    if (!(editorBox && chipBox && toolbarBox)) {
      return;
    }
    expect(chipBox.y).toBe(editorBox.y + editorBox.height + 4);
    expect(toolbarBox.y).toBeGreaterThan(chipBox.y + chipBox.height);
    await expect(input).toHaveCSS("font-family", SYSTEM_FONT);
    await expect(input).toHaveCSS("font-size", "14px");
    await expect(input).toHaveCSS("font-weight", "400");
    await expect(input).toHaveCSS("line-height", "20px");
    await expect(chip).toHaveCSS("height", "24px");
    await expect(chip).toHaveCSS("border-radius", "6px");
    for (const name of ["Attach", "Emoji", "More"]) {
      const button = composer.getByRole("button", { name, exact: true });
      await expect(button).toHaveCSS("width", "24px");
      await expect(button).toHaveCSS("height", "24px");
      await expect(button.locator("svg")).toHaveCSS("width", "16px");
      await expect(button.locator("svg")).toHaveCSS("height", "16px");
      await expect(button.locator("svg")).toHaveAttribute(
        "viewBox",
        "0 0 24 24"
      );
      await expect(button.locator("svg")).toHaveAttribute(
        "stroke-width",
        "1.75"
      );
    }
    await expect(composer.locator("[data-focused]")).toHaveCSS(
      "border-radius",
      "10px"
    );
    await expect(composer.locator("[data-focused]")).toHaveCSS(
      "background-color",
      theme === "dark" ? "rgb(24, 24, 27)" : "rgb(255, 255, 255)"
    );
    await composer.screenshot({
      path: info.outputPath(`composer-${theme}.png`),
    });
    await input.fill("Here are the files for review.");
    await composer
      .getByRole("button", { name: "Remove pilot-brief.pdf" })
      .click();
    await expect(composer.locator("[data-file-chip]")).toHaveCount(2);
    await expect(input).toHaveText("Here are the files for review.");
    await composer.getByRole("button", { name: SEND }).first().click();
    await expect(composer.locator("[data-file-chip]")).toHaveCount(0);
    await expect(input).toBeEmpty();
  });
}

test("upload states remain below the draft and block sending", async ({
  page,
}) => {
  await page.goto(`${preview}attachments`);
  const composer = page.locator("[data-composer]");
  await expect(composer.getByRole("textbox")).toBeFocused({ timeout: 30_000 });
  await expect(
    composer.locator('[data-file-chip][data-state="uploading"]')
  ).toBeVisible();
  await expect(
    composer.locator('[data-file-chip][data-state="failed"]')
  ).toBeVisible();
  await expect(
    composer.getByRole("button", { name: SEND }).first()
  ).toBeDisabled();
  await composer.getByRole("button", { name: "Remove board.png" }).click();
  await composer.getByRole("button", { name: "Remove pricing.xlsx" }).click();
  await expect(composer.getByRole("textbox")).toHaveText(
    "Q4 launch files attached"
  );
  await expect(
    composer.getByRole("button", { name: SEND }).first()
  ).toBeEnabled();
});

test("typing @ still opens mentions without a toolbar button", async ({
  page,
}) => {
  await page.goto(`${preview}focused`);
  const composer = page.locator("[data-composer]");
  const input = composer.getByRole("textbox");
  await expect(input).toBeFocused({ timeout: 30_000 });
  await expect(
    composer.getByRole("button", { name: "Mention someone" })
  ).toHaveCount(0);
  await input.fill("");
  await input.pressSequentially("@");
  await expect(page.locator("#composer-suggestions")).toBeVisible();
});

for (const [scene, theme] of [
  ["idle", "dark"],
  ["thread", "light"],
] as const) {
  test(`composer tools keep their actions and geometry · ${scene} · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const thread = scene === "thread" ? "&thread=%221792399200.000000%22" : "";
    await page.goto(`${preview}${scene}${thread}`);
    const surface = thread
      ? page.getByRole("complementary", { name: "Thread" })
      : page.getByRole("main");
    const composer = surface.locator("[data-composer]");
    const input = composer.getByRole("textbox");
    await expect(input).toBeVisible({ timeout: 30_000 });
    await expectHydrated(input);
    await input.fill("Ready");
    const [attach, emoji, more] = ["Attach", "Emoji", "More"].map((name) =>
      composer.getByRole("button", { name, exact: true })
    );
    const geometry = () =>
      Promise.all([attach, emoji, more].map((button) => button.boundingBox()));
    const initial = await geometry();
    expect(initial.map((box) => box?.width)).toEqual([24, 24, 24]);
    expect(initial.map((box) => box?.height)).toEqual([24, 24, 24]);
    expect(
      initial.slice(1).map((box, i) => (box?.x ?? 0) - (initial[i]?.x ?? 0))
    ).toEqual([26, 26]);

    await emoji.hover();
    const hovered = await emoji.evaluate(
      (node) => getComputedStyle(node).backgroundColor
    );
    await page.mouse.down();
    await expect(emoji).not.toHaveCSS("background-color", hovered);
    expect(await geometry()).toEqual(initial);
    await page.mouse.move(1, 1);
    await page.mouse.up();
    await emoji.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(attach).toBeFocused();
    await expect(attach).toHaveCSS("box-shadow", INSET);
    await composer.screenshot({
      path: info.outputPath(`tools-${scene}-${theme}.png`),
    });

    await page.keyboard.press("Enter");
    const upload = page.getByRole("menuitem", { name: "Upload from computer" });
    await expect(upload).toBeVisible();
    await page.keyboard.press("Escape");
    await more.click();
    await expect(upload).toBeVisible();
    await page.keyboard.press("Escape");
    await emoji.click();
    const search = page.getByRole("textbox", { name: "Search emoji" });
    await search.fill("rocket");
    await page.getByRole("button", { name: ":rocket:", exact: true }).click();
    await expect(
      input.locator('[data-token="Emoji"][data-value="rocket"]')
    ).toHaveCount(1);
    await expect(input).toBeFocused();
  });
}

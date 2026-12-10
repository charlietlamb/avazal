import { expect, test } from "@playwright/test";
import { composer, openChat, sidebarLink } from "../chat";

test("the titlebar toggle previews navigation without moving or docking the page", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openChat(page);
  const panel = page.locator("[data-sidebar-preview]");
  const dockedToggle = panel.getByRole("button", { name: "Toggle sidebar" });
  const trigger = page
    .locator("[data-tab-strip]")
    .getByRole("button", { name: "Toggle sidebar" });
  const rail = page.getByRole("navigation", { name: "Apps", exact: true });
  const main = page.locator("[data-pane-grid] main");
  const position = () => main.boundingBox();

  await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
  const initial = (await position())?.x ?? 0;
  const expectLeftEdge = (left: number) =>
    expect.poll(async () => (await position())?.x ?? 0).toBeCloseTo(left, 0);
  await dockedToggle.click();
  await expect(panel).toHaveAttribute("inert", "");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  const railEdge = await rail.evaluate(
    (element) => element.getBoundingClientRect().right
  );
  await expectLeftEdge(railEdge + 1);
  expect(initial).toBeGreaterThan(railEdge + 1);
  await rail.getByRole("link", { name: "Home" }).hover();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "hidden");
  const collapsed = await position();

  await trigger.hover();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const surface = panel.locator('[data-slot="sidebar-inner"]');
  await expect(surface).toHaveCSS("transition-property", "opacity, translate");
  await expect(surface).toHaveCSS("opacity", "1");
  const general = sidebarLink(page, "general");
  await general.hover();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "pointer");
  expect(await position()).toEqual(collapsed);
  await page.mouse.move(700, 180);
  await expect(panel).toHaveAttribute("inert", "");
  await expect(surface).toHaveCSS("opacity", "0");
  expect(await position()).toEqual(collapsed);

  await trigger.hover();
  await trigger.click();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
  await expectLeftEdge(initial);
  await dockedToggle.click();
  await expectLeftEdge(railEdge + 1);

  await trigger.hover();
  await general.click();
  await expect(composer(page, "Message #general")).toBeFocused();
  await expect(panel).not.toHaveAttribute("data-sidebar-preview", "docked");
});

for (const resize of [false, true]) {
  test(`keeps the ${resize ? "resized" : "default"} sidebar width across reloads`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openChat(page, "/dev/chat?conversation=chcv_c0design");
    const panel = page.locator("[data-sidebar-preview]");
    const dockedToggle = panel.getByRole("button", { name: "Toggle sidebar" });
    const trigger = page
      .locator("[data-tab-strip]")
      .getByRole("button", { name: "Toggle sidebar" });
    const main = page.locator("[data-pane-grid] main");
    const left = async () => (await main.boundingBox())?.x ?? 0;
    const initial = await left();

    if (resize) {
      await page.getByRole("separator", { name: "Resize sidebar" }).hover();
      await page.mouse.down();
      await page.mouse.move(initial + 44, 300, { steps: 5 });
      await page.mouse.up();
      await expect.poll(left).toBeGreaterThan(initial);
    }
    const dockedWidth = await left();
    await dockedToggle.click();
    await expect(trigger).toBeVisible();
    await page.reload();
    await expect(panel).toHaveAttribute("data-sidebar-preview", "hidden");
    await trigger.click();
    await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
    await expect
      .poll(async () => Math.abs((await left()) - dockedWidth))
      .toBeLessThan(1);
    await page.reload();
    await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
    await expect
      .poll(async () => Math.abs((await left()) - dockedWidth))
      .toBeLessThan(1);
  });
}

test("keyboard preview takes focus, dismisses with Escape, and respects reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openChat(page);
  const panel = page.locator("[data-sidebar-preview]");
  const dockedToggle = panel.getByRole("button", { name: "Toggle sidebar" });
  const trigger = page
    .locator("[data-tab-strip]")
    .getByRole("button", { name: "Toggle sidebar" });

  await dockedToggle.press("Enter");
  await expect(trigger).toBeFocused();
  await trigger.hover();
  const surface = panel.locator('[data-slot="sidebar-inner"]');
  await expect(surface).toHaveCSS("transition-duration", "0s");
  await expect(surface).toHaveCSS("translate", "none");
  await page.mouse.move(700, 180);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await trigger.press("ArrowDown");
  await expect(panel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(panel).toHaveAttribute("inert", "");
  await trigger.press("Enter");
  await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
  await expect(panel).toBeFocused();
});

test.describe("touch sidebar", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("opens the existing mobile sheet instead of a preview", async ({
    page,
  }) => {
    await page.goto("/w/chat");
    const trigger = page.getByRole("button", { name: "Toggle sidebar" });
    const sheet = page.getByRole("dialog", { name: "Sidebar" });
    await expect(trigger).toBeVisible();
    await expect(page.locator("[data-sidebar-rail]")).toHaveCount(0);
    await trigger.tap();
    await expect(sheet.getByRole("navigation", { name: "Apps" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });
});

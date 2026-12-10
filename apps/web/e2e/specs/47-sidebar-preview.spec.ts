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
  const handle = page.getByRole("separator", { name: "Resize sidebar" });
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move(initial + 44, 300, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await position())?.x).toBeGreaterThan(initial);
  const dockedX = (await position())?.x ?? 0;
  const expectDockedWidth = () =>
    expect
      .poll(async () => Math.abs(((await position())?.x ?? 0) - dockedX))
      .toBeLessThan(1);
  await dockedToggle.click();
  await expect(panel).toHaveAttribute("inert", "");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  const railEdge = await rail.evaluate(
    (element) => element.getBoundingClientRect().right
  );
  await expect
    .poll(async () => (await position())?.x ?? 0)
    .toBeCloseTo(railEdge + 1, 0);
  expect(dockedX).toBeGreaterThan(railEdge + 1);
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
  await expectDockedWidth();
  await dockedToggle.click();
  await expect.poll(position).toEqual(collapsed);

  await trigger.hover();
  await general.click();
  await expect(composer(page, "Message #general")).toBeFocused();
  await page.reload();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "hidden");

  await trigger.hover();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "pointer");
  await trigger.click();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
  await expectDockedWidth();
  await page.reload();
  await expect(panel).toHaveAttribute("data-sidebar-preview", "docked");
  await expectDockedWidth();
});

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

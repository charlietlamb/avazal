import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";
import { viewRendered, viewSource } from "../document-modes";

async function setup(page: Page, count = 12) {
  const document = {
    node: {
      id: "doc_outline",
      name: "Northwind pilot",
      kind: "file",
      parentId: null,
      revisionId: "drev_base",
      version: 1,
      updatedAt: "2026-10-29T00:00:00Z",
    },
    markdown: Array.from(
      { length: count },
      (_, i) =>
        `${"#".repeat((i % 3) + 1)} Section ${i + 1}\n\n${"Next steps for the Northwind pilot.\n\n".repeat(12)}`
    ).join("\n"),
    draft: null as null | {
      markdown: string;
      revisionId: string;
      baseRevisionId: string;
      generation: number;
    },
    source: {
      provider: "slack",
      remoteId: "FTEST",
      url: "https://example.com/canvas",
      canWrite: false,
    },
  };
  await page.route("**/v1/documents**", (route) => {
    if (route.request().method() === "PUT") {
      document.draft = {
        markdown: route.request().postDataJSON().markdown,
        revisionId: "drev_draft",
        baseRevisionId: "drev_base",
        generation: (document.draft?.generation ?? 0) + 1,
      };
    }
    return route.fulfill({ json: document });
  });
  await page.goto("/dev/document-sync?source=true");
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toBeVisible({ timeout: 20_000 });
  return page.getByRole("navigation", { name: "Canvas sections" });
}

test("jumps within the canvas and follows ordinary scrolling", async ({
  page,
}) => {
  const rail = await setup(page);
  await expect(rail.getByRole("button")).toHaveCount(12);
  const first = rail.getByRole("button", {
    name: "Jump to Section 1",
    exact: true,
  });
  await expect(first).toHaveAttribute("aria-current", "location");
  const section = rail.getByRole("button", {
    name: "Jump to Section 7",
    exact: true,
  });
  await section.click();
  await expect(section).toHaveAttribute("aria-current", "location");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.locator("[data-canvas-scroll]").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(
    rail.getByRole("button", { name: "Jump to Section 12" })
  ).toHaveAttribute("aria-current", "location");
  await first.click();
  await expect
    .poll(() =>
      page.locator("[data-canvas-scroll]").evaluate((el) => el.scrollTop)
    )
    .toBe(0);
});

test("preserves selection on pointer jumps and supports keyboard and tooltips", async ({
  page,
}) => {
  const rail = await setup(page);
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await editor.click();
  await editor.press("ControlOrMeta+Home");
  const before = await page.evaluate(() => ({
    text: window.getSelection()?.anchorNode?.textContent,
    offset: window.getSelection()?.anchorOffset,
  }));
  const jump = rail.getByRole("button", { name: "Jump to Section 8" });
  await jump.click();
  expect(
    await page.evaluate(() => ({
      text: window.getSelection()?.anchorNode?.textContent,
      offset: window.getSelection()?.anchorOffset,
    }))
  ).toEqual(before);
  await jump.focus();
  await jump.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("tooltip", { name: "Section 8", exact: true })
  ).toContainText("Section 8");
  await jump.press("Enter");
  await expect(jump).toHaveAttribute("aria-current", "location");
});

test("updates headings while editing and hides after deletion", async ({
  page,
}) => {
  const rail = await setup(page, 3);
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await editor.press("ControlOrMeta+Home");
  await page.keyboard.type("Updated ");
  await expect(
    rail.getByRole("button", { name: "Jump to Updated Section 1" })
  ).toBeVisible();
  await editor.press("ControlOrMeta+a");
  await editor.press("Backspace");
  await expect(rail).toHaveCount(0);
});

test("hides in source mode and narrow panes without horizontal overflow", async ({
  page,
}) => {
  const rail = await setup(page);
  await viewSource(page);
  await expect(rail).toHaveCount(0);
  await viewRendered(page);
  await expect(rail).toBeVisible();
  await page.setViewportSize({ width: 800, height: 800 });
  await expect(rail).toBeHidden();
  const sizes = await page
    .locator("[data-canvas-scroll]")
    .evaluate((el) => ({ width: el.clientWidth, scroll: el.scrollWidth }));
  expect(sizes.scroll).toBeLessThanOrEqual(sizes.width);
});

for (const theme of ["light", "dark"]) {
  test(`long outlines fit the canvas in ${theme}`, async ({ page }) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    const rail = await setup(page, 80);
    await expect(page.locator("html")).toHaveClass(new RegExp(theme));
    await expect(rail.getByRole("button")).toHaveCount(80);
    const bounds = await rail.boundingBox();
    const canvas = await page.locator(".canvas-document").boundingBox();
    if (!(bounds && canvas)) {
      throw new Error("Outline or canvas is not visible");
    }
    expect(bounds.y).toBeGreaterThanOrEqual(canvas.y);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(
      canvas.y + canvas.height
    );
    const last = rail.getByRole("button", { name: "Jump to Section 80" });
    await last.focus();
    await last.press("Enter");
    await expect(last).toHaveAttribute("aria-current", "location");
    await page.screenshot({
      path: `../../.audit/files-sync/screenshots/canvas-outline-${theme}.png`,
    });
  });
}

for (const theme of ["light", "dark"]) {
  test(`local preview in ${theme} and mobile`, async ({ page }) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await page.goto("/dev/canvas-outline?sample=typography");
    await expect(
      page.getByRole("textbox", { name: "Document editor" })
    ).toBeVisible({ timeout: 20_000 });
    const rail = page.getByRole("navigation", { name: "Canvas sections" });
    await expect(rail).toBeVisible();
    await page.screenshot({
      path: `../../.audit/files-sync/screenshots/canvas-outline-preview-${theme}.png`,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(rail).toBeHidden();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(375);
  });
}

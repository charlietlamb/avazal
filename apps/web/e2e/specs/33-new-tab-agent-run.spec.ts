import { expect, test } from "@playwright/test";
import { ensureFakeKey, serveConnections } from "../agents";

const ACTIVE_TAB = '[data-design="blank-tab"]:has([aria-current="page"])';
const SCENE = '[data-design="new-tab-scene"]';
const BACKDROP = '[data-design="new-tab"] [data-design="new-tab-backdrop"]';
const RUN_URL = /\/agents\?run=/;
const SETTINGS_URL = /\/settings\/coding-agents/;

test("New tab becomes a run composer in place and opens the started run", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/agents");
  await ensureFakeKey(page);
  await page.reload();

  const tabs = page.getByRole("navigation", { name: "Open tabs" });
  const addTab = tabs.locator("[data-tab-new]");
  await addTab.click();
  const active = tabs.locator(ACTIVE_TAB);
  const id = await active.getAttribute("data-tab-id");
  expect(id).toBeTruthy();
  const backdrop = await page.locator(BACKDROP).elementHandle();
  const backdropBox = await backdrop.boundingBox();
  expect(backdropBox).not.toBeNull();

  const openRun = page.getByRole("button", { name: "New agent run" });
  const back = page.getByRole("button", { name: "Back to search" });
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  const search = page.getByRole("combobox", { name: "Search commands" });
  await search.press("ArrowDown");
  await expect(openRun).toBeHidden();
  await search.press("Escape");
  await openRun.click();
  await expect(
    active.getByRole("button", { name: "New run", exact: true })
  ).toBeVisible();
  await expect(active).toHaveAttribute("data-tab-id", id ?? "");
  await expect(prompt).toBeFocused();
  expect(await backdrop.boundingBox()).toEqual(backdropBox);

  const draft = "Review the onboarding checklist";
  await prompt.fill(draft);
  await back.click();
  await expect(search).toBeFocused();
  await openRun.press("Enter");
  await expect(prompt).toHaveValue(draft);
  expect(
    await page.locator(SCENE).evaluate((node) => node.getAnimations().length)
  ).toBe(0);

  await tabs.getByRole("link", { name: "Agents", exact: true }).click();
  await tabs.getByRole("button", { name: "New run", exact: true }).click();
  await expect(prompt).toHaveValue(draft);

  await page.getByRole("button", { name: "Start run" }).click();
  await expect(page).toHaveURL(RUN_URL);
  await expect(
    page.getByRole("heading", { name: draft, exact: true })
  ).toBeVisible();
  await expect(
    tabs.getByRole("button", { name: "New run", exact: true })
  ).toHaveCount(0);
});

test("pointer switching skips motion when reduced motion is on", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await serveConnections(page, () => []);
  await page.goto("/agents");
  await page.locator("[data-tab-new]").click();
  await page.getByRole("button", { name: "New agent run" }).click();
  await expect(page.getByRole("textbox", { name: "Prompt" })).toBeFocused();
  expect(
    await page.locator(SCENE).evaluate((node) => node.getAnimations().length)
  ).toBe(0);
  await page.getByRole("button", { name: "Connect an agent" }).click();
  await expect(page).toHaveURL(SETTINGS_URL);
});

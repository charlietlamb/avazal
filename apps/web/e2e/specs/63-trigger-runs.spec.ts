import { expect, type Page, test } from "@playwright/test";
import { stackQuery } from "../support";
import {
  clearTriggers,
  DONE_MESSAGE,
  ESCALATIONS,
  seedTriggers,
  triggerPane,
  triggerRow,
} from "../trigger-seed";

const RUNS_URL = /view=runs/;
const OF_URL = /of=trg_/;
const RUN_URL = /\/agents\?run=arun_/;
const DRAFTED = /saved as draft$/;
const SKIPPED_URL = /status=skipped/;
const STANDARD = /^Standard/;
const RELAXED = /^Relaxed/;
const ANY = /.*/;

const runs = (page: Page) => page.locator('[data-design="trigger-run"]');
const paneRuns = (page: Page) =>
  triggerPane(page).locator('[data-design="pane-run"]');

const seeded = async (page: Page) => {
  const seed = await seedTriggers(page);
  await expect
    .poll(async () =>
      (
        await stackQuery<{ state: string }>(
          "SELECT state FROM agent_runs WHERE id = $1",
          [seed.runs.failed]
        )
      ).map(({ state }) => state)
    )
    .toEqual(["failed"]);
  await page.reload();
  return seed;
};

const openPane = async (page: Page, name: string) => {
  await triggerRow(page, name)
    .getByRole("button", { name: `Open ${name}` })
    .click();
  await expect(triggerPane(page)).toBeVisible();
};

for (const theme of ["light", "dark"] as const) {
  test(`list, pane, Runs and empty states read clearly · ${theme}`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 1440, height: 900 });
    const shot = (name: string) =>
      page.screenshot({ path: info.outputPath(`after-${name}-${theme}.png`) });
    await seeded(page);

    const escalations = triggerRow(page, ESCALATIONS);
    await expect(escalations).toHaveAttribute("data-design", "trigger-row");
    await expect(
      escalations.locator("[data-design=trigger-status]")
    ).not.toBeEmpty();
    await shot("list");

    await openPane(page, ESCALATIONS);
    await expect(
      triggerPane(page).getByRole("slider", { name: "Sensitivity" })
    ).toBeVisible();
    await expect(
      triggerPane(page).locator('[data-design="run-fix"]')
    ).toBeVisible();
    const pane = await triggerPane(page).boundingBox();
    const sliderTrack = triggerPane(page).locator(
      '[data-design="sensitivity-track"]'
    );
    const track = await sliderTrack.boundingBox();
    const list = await page
      .locator('[data-design="triggers-body"]')
      .boundingBox();
    expect(pane?.width).toBeCloseTo(400, 0);
    expect(track?.width).toBeCloseTo(360, 0);
    expect(track?.height).toBe(28);
    await expect(sliderTrack).toHaveCSS("border-radius", "8px");
    expect(pane?.y).toBeCloseTo((list?.y ?? 0) - 44, 0);
    await shot("pane");
    await triggerPane(page)
      .getByRole("button", { name: "Close trigger" })
      .click();
    await expect(triggerPane(page)).toHaveCount(0);
    await expect(escalations).toBeVisible();

    await page.getByRole("tab", { name: "Runs" }).click();
    await expect(page).toHaveURL(RUNS_URL);
    const failed = runs(page).and(page.locator('[data-status="failed"]'));
    await expect(failed.locator('[data-design="run-fix"]')).toBeVisible();
    await shot("runs");

    await clearTriggers(page);
    await page.goto("/settings/triggers");
    await expect(page.getByText("Start from an example")).toBeVisible();
    await shot("empty");
  });
}

test("opening a new tab preserves its card while a trigger pane is open", async ({
  page,
}) => {
  await seeded(page);
  const surface = page.locator("main[data-card-surface]");
  const border = await surface.evaluate(
    (card) => getComputedStyle(card).borderTopWidth
  );
  expect(Number.parseFloat(border)).toBeGreaterThan(0);

  await openPane(page, ESCALATIONS);
  await expect(surface).toHaveCSS("border-top-width", "0px");
  await page.getByRole("button", { name: "New tab" }).click();
  await expect(page.getByRole("region", { name: "New tab" })).toBeVisible();
  await expect(surface).toHaveCSS("border-top-width", border);
});

test("the trigger pane preserves the Settings focus outline in a split", async ({
  page,
}) => {
  await seeded(page);
  await openPane(page, ESCALATIONS);

  await page.locator('[data-tab-id="settings"]').click({ button: "right" });
  await page.getByRole("menuitem", { name: "Split down" }).click();

  const main = page.locator('[data-pane-card="main"]');
  const surface = main.locator(":scope > [data-card-surface]");
  await expect(page.locator("[data-pane-split]")).toBeVisible();
  await expect(main).not.toHaveAttribute("data-focused", "");
  const restColor = await surface.evaluate(
    (card) => getComputedStyle(card).borderTopColor
  );

  await main.getByRole("heading", { name: "Triggers", exact: true }).click();
  await expect(main).toHaveAttribute("data-focused", "");
  await expect(surface).toHaveCSS("border-top-width", "1px");
  await expect(surface).not.toHaveCSS("border-top-color", restColor);
});

test("Runs lists trigger runs and skips, newest first, by day", async ({
  page,
}) => {
  await seeded(page);
  await page.getByRole("tab", { name: "Runs" }).click();
  await expect(page).toHaveURL(RUNS_URL);

  await expect(runs(page)).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByText("Yesterday")).toBeVisible();
  await expect(
    runs(page).and(page.locator('[data-status="skipped"]'))
  ).toContainText("Close, would run at Relaxed");
  await expect(
    runs(page).filter({ hasText: DONE_MESSAGE }).first()
  ).toHaveAttribute("data-status", "done");

  await page.getByRole("button", { name: "Status" }).click();
  await page.getByRole("menuitem", { name: "Skipped" }).click();
  await expect(page).toHaveURL(SKIPPED_URL);
  await expect(runs(page)).toHaveCount(1);
  await page.reload();
  await expect(runs(page)).toHaveCount(1);
});

test("a failed run opens with its cause, a draft link and Retry", async ({
  page,
}) => {
  const { runs: seededRuns } = await seeded(page);
  await page.goto("/settings/triggers?view=runs");

  const failed = runs(page).and(page.locator('[data-status="failed"]'));
  const fix = failed.locator('[data-design="run-fix"]');
  await expect(fix).toBeVisible();
  await expect(fix.locator("span").first()).toHaveText(DRAFTED);
  await expect(fix.getByRole("link", { name: "Open draft" })).toBeVisible();

  const toggle = failed.getByRole("button", { name: `${ESCALATIONS}: Failed` });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(fix).toHaveCount(0);
  await toggle.click();
  await expect(fix).toBeVisible();

  const before = await runs(page).count();
  const retried = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/${seededRuns.failed}/retry`) &&
      response.request().method() === "POST"
  );
  await fix.getByRole("button", { name: "Retry" }).click();
  expect((await retried).ok()).toBe(true);
  await expect(runs(page)).toHaveCount(before + 1);
  await page.getByRole("button", { name: "Source" }).click();
  await page.getByRole("menuitem", { name: "Retry" }).click();
  await expect(runs(page)).toHaveCount(1);
  await expect(runs(page).first()).toContainText(ESCALATIONS);
});

test("the pane changes sensitivity, runs now and links to its runs", async ({
  page,
}) => {
  const { ids } = await seeded(page);
  await openPane(page, ESCALATIONS);
  const pane = triggerPane(page);

  const slider = pane.getByRole("slider", { name: "Sensitivity" });
  await expect(slider).toHaveAttribute("aria-valuetext", STANDARD);
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes(`/v1/triggers/${ids.escalations}`) &&
      response.request().method() === "PUT"
  );
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  expect((await saved).ok()).toBe(true);
  await expect(slider).toHaveAttribute("aria-valuetext", RELAXED);
  await expect(
    pane.locator('[data-design="sensitivity-caught"]')
  ).toContainText("posted as drafts");
  await page.reload();
  await expect(
    triggerPane(page).getByRole("slider", { name: "Sensitivity" })
  ).toHaveAttribute("aria-valuetext", RELAXED);

  await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", STANDARD);
  const track = pane.locator('[data-design="sensitivity-track"]');
  const box = await track.boundingBox();
  if (box === null) {
    throw new Error("Sensitivity track is hidden");
  }
  const clicked = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/v1/triggers/${ids.escalations}`) &&
      response.request().method() === "PUT" &&
      response.request().postDataJSON().sensitivity === "relaxed"
  );
  await track.click({
    position: { x: (box.width * 5) / 6, y: box.height / 2 },
  });
  expect((await clicked).ok()).toBe(true);
  await expect(slider).toHaveAttribute("aria-valuetext", RELAXED);

  const before = await paneRuns(page).count();
  await pane.getByRole("button", { name: `${ESCALATIONS} actions` }).click();
  await page.getByRole("menuitem", { name: "Run now" }).click();
  await expect(paneRuns(page)).toHaveCount(Math.min(before + 1, 6));
  await expect(paneRuns(page).first()).toContainText("Run now");

  await pane.getByRole("link", { name: "All runs" }).click();
  await expect(page).toHaveURL(OF_URL);
  await expect(runs(page).filter({ hasNotText: ESCALATIONS })).toHaveCount(0);
  await runs(page)
    .and(page.locator('[data-status="done"]'))
    .first()
    .getByRole("link")
    .click();
  await expect(page).toHaveURL(RUN_URL);
});

for (const theme of ["light", "dark"] as const) {
  test(`a key-revoked trigger shows Key revoked and Reconnect clears it · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    const { ids } = await seeded(page);
    await stackQuery(
      "UPDATE triggers SET paused_reason = 'key_broken', notified_at = now() WHERE id = $1",
      [ids.escalations]
    );
    await page.reload();

    const row = triggerRow(page, ESCALATIONS);
    await expect(row).toHaveAttribute("data-paused", "key_broken");
    await expect(row.locator('[data-design="trigger-status"]')).toHaveText(
      "Key revoked"
    );
    await row.getByRole("button", { name: "Reconnect" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("API key").fill("fake_e2e_key_5678");
    await dialog.getByRole("button", { name: "Connect" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).not.toHaveAttribute("data-paused", ANY);
    await page.reload();
    await expect(row.getByText("Key revoked")).toHaveCount(0);
  });
}

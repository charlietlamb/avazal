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
const RUN_URL = /\/w\/agents\?run=arun_/;
const DRAFTED = /saved as draft$/;
const SKIPPED_URL = /status=skipped/;
const SOURCE_URL = /[?&]cause=message/;
const SOURCE_CLEAR = "Clear Source filter: Message";
const DETAILS_URL = /[?&]run=arun_/;
const STANDARD = /^Standard/;
const RELAXED = /^Relaxed/;
const ANY = /.*/;
const OPEN_TRIGGER = /^Open /;
const REMOVE_CHANNEL_POST = /^Remove Posts in #/;
const DRAFT_IN_THREAD_ROUTE = /Drafts in the thread/;
const SENSITIVITY_ESTIMATE = /^Would have caught/;
const INSET_OUTLINE = /0px 0px 0px 1px inset/;

const runs = (page: Page) => page.locator('[data-design="trigger-run"]');
const details = (page: Page) =>
  page.getByRole("complementary", { name: "Run details" });
const paneRuns = (page: Page) =>
  triggerPane(page).locator('[data-design="pane-run"]');

const loadedResources = (page: Page) =>
  page.evaluate(() => performance.getEntriesByType("resource").length);

const reloadSettled = async (page: Page) => {
  await expect
    .poll(
      async () => {
        const before = await loadedResources(page);
        await page.waitForTimeout(500);
        return (await loadedResources(page)) - before;
      },
      { timeout: 20_000 }
    )
    .toBe(0);
  await page.reload();
};

const seeded = async (page: Page) => {
  const seed = await seedTriggers(page);
  await expect
    .poll(async () =>
      (
        await stackQuery<{ state: string }>(
          "SELECT state FROM agent_runs WHERE id = ANY($1) ORDER BY id = $2 DESC",
          [[seed.runs.failed, seed.runs.undelivered], seed.runs.failed]
        )
      ).map(({ state }) => state)
    )
    .toEqual(["failed", "review"]);
  await reloadSettled(page);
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
    const { runs: seededRuns } = await seeded(page);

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
    await expect(triggerPane(page)).toHaveCSS(
      "border-radius",
      theme === "light" ? "10px" : "12px"
    );
    const retry = triggerPane(page).getByRole("button", { name: "Retry" });
    await expect(retry).toHaveCSS("box-shadow", INSET_OUTLINE);
    const postElsewhere = triggerPane(page).getByRole("link", {
      name: "Post elsewhere",
    });
    await expect(postElsewhere).toBeVisible();
    await expect(postElsewhere).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)"
    );
    await expect(postElsewhere).toHaveCSS("box-shadow", "none");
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
    await expect(
      triggerPane(page).getByText(SENSITIVITY_ESTIMATE)
    ).toBeVisible();
    await shot("pane");
    await triggerPane(page)
      .getByRole("button", { name: "Close trigger" })
      .click();
    await expect(triggerPane(page)).toHaveCount(0);
    await expect(escalations).toBeVisible();

    await page.getByRole("tab", { name: "Runs" }).click();
    await expect(page).toHaveURL(RUNS_URL);
    const failed = runs(page).and(page.locator('[data-status="failed"]'));
    await expect(failed.getByRole("button")).toHaveCSS("height", "35px");
    const filters = page.locator('[data-design="run-filters"]');
    await expect(filters.getByRole("button")).toHaveCount(2);
    await expect(filters.getByRole("button", { name: "Outcome" })).toHaveCSS(
      "height",
      "26px"
    );
    await failed.getByRole("button").click();
    await expect(details(page)).toHaveCSS("width", "400px");
    await expect(
      details(page).getByRole("button", { name: "Retry" })
    ).not.toHaveCSS("box-shadow", INSET_OUTLINE);
    await shot("runs");

    await page.goto(
      `/w/settings/triggers?view=runs&cause=message&run=${seededRuns.failed}`
    );
    const clearSource = filters.getByRole("button", { name: SOURCE_CLEAR });
    await expect(filters.locator('[aria-haspopup="menu"]')).toHaveCount(2);
    await expect(clearSource).toHaveCSS("height", "26px");
    await expect(clearSource).toContainText("Source: Message");
    await expect(
      details(page).getByRole("button", { name: "Retry" })
    ).toBeVisible();
    await shot("runs-source");

    await clearTriggers(page);
    await page.goto("/w/settings/triggers");
    await expect(page.getByText("Start from an example")).toBeVisible();
    await shot("empty");
  });
}

test("pane navigation follows the visible row order without wrapping", async ({
  page,
}) => {
  await seeded(page);
  const rows = page.locator('[data-design="trigger-row"]');
  await expect(rows).toHaveCount(4);
  const count = await rows.count();
  const rowButton = (index: number) =>
    rows.nth(index).getByRole("button", { name: OPEN_TRIGGER });
  await rowButton(0).click();
  const pane = triggerPane(page);
  const previous = pane.getByRole("button", { name: "Previous trigger" });
  const next = pane.getByRole("button", { name: "Next trigger" });
  await expect(previous).toBeDisabled();
  await next.focus();
  for (let index = 1; index < count; index++) {
    await next.press("Enter");
    await expect(rowButton(index)).toHaveAttribute("aria-pressed", "true");
    await expect(next).toBeFocused();
  }
  await expect(next).toBeDisabled();
  await next.press("Enter");
  await expect(rowButton(count - 1)).toHaveAttribute("aria-pressed", "true");
  await previous.click();
  await expect(rowButton(count - 2)).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(rowButton(count - 2)).toHaveAttribute("aria-pressed", "true");
});

test("channel remediation is distinct from agent retry and opens the existing editor", async ({
  page,
}) => {
  const { ids, runs: seededRuns } = await seeded(page);
  await openPane(page, ESCALATIONS);
  const pane = triggerPane(page);
  const delivery = pane.locator('[data-design="trigger-delivery-fix"]');
  const retry = pane.locator('[data-design="run-fix"]');
  await expect(delivery).toContainText("The owner isn't in that channel.");
  await expect(delivery.locator("time[datetime]")).toBeVisible();
  await expect(delivery.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await expect(retry.getByRole("button", { name: "Retry" })).toBeVisible();
  const slider = await pane.getByRole("slider").boundingBox();
  expect((await delivery.boundingBox())?.y).toBeLessThan(slider?.y ?? 0);
  expect((await retry.boundingBox())?.y).toBeGreaterThan(slider?.y ?? 0);
  const postElsewhere = delivery.getByRole("link", { name: "Post elsewhere" });
  await postElsewhere.focus();
  await postElsewhere.press("Enter");
  await expect(page).toHaveURL(
    `/w/settings/triggers/${ids.escalations}?detailed=true`
  );
  const editor = page.locator('[data-design="trigger-editor"]');
  await expect(editor.getByText("Reports", { exact: true })).toBeVisible();

  await page.goBack();
  await expect(delivery).toBeVisible();
  await stackQuery(
    "UPDATE agent_runs SET deliveries = jsonb_set(deliveries, '{0,at}', to_jsonb(now())) WHERE id = $1",
    [seededRuns.done]
  );
  await reloadSettled(page);
  await expect(pane).toBeVisible();
  await expect(retry).toBeVisible();
  await expect(delivery).toHaveCount(0);

  await stackQuery(
    "UPDATE agent_runs SET deliveries = jsonb_set(deliveries, '{0,at}', to_jsonb(now())) WHERE id = $1",
    [seededRuns.undelivered]
  );
  await reloadSettled(page);
  await expect(delivery).toBeVisible();
  await page.getByRole("tab", { name: "Runs" }).click();
  await runs(page)
    .and(page.locator('[data-status="undelivered"]'))
    .getByRole("button")
    .click();
  await expect(details(page)).toContainText("The owner isn't in that channel.");
  await details(page).getByRole("link", { name: "Post elsewhere" }).click();
  await expect(editor.getByText("Reports", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: REMOVE_CHANNEL_POST }).click();
  await editor.getByRole("button", { name: "+ route" }).click();
  await page.getByRole("menuitem", { name: DRAFT_IN_THREAD_ROUTE }).click();
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL("/w/settings/triggers");
  await openPane(page, ESCALATIONS);
  await expect(pane).toContainText("drafts in the thread");
  await expect(delivery).toHaveCount(0);
  await expect(retry).toBeVisible();

  const retried = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/${seededRuns.failed}/retry`) &&
      response.request().method() === "POST"
  );
  await retry.getByRole("button", { name: "Retry" }).click();
  expect((await retried).ok()).toBe(true);
});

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

  await expect(runs(page)).toHaveCount(5);
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByText("Yesterday")).toBeVisible();
  const skipped = runs(page).and(page.locator('[data-status="skipped"]'));
  await skipped.getByRole("button").press("Enter");
  await expect(details(page)).toContainText("Close, would run at Relaxed");
  await expect(
    details(page).getByRole("link", { name: "Open agent run" })
  ).toHaveCount(0);
  await details(page)
    .getByRole("button", { name: "Close run details" })
    .click();
  await expect(
    runs(page).filter({ hasText: DONE_MESSAGE }).first()
  ).toHaveAttribute("data-status", "done");

  await page.getByRole("button", { name: "Outcome" }).click();
  await page.getByRole("menuitem", { name: "Skipped" }).click();
  await expect(page).toHaveURL(SKIPPED_URL);
  await expect(runs(page)).toHaveCount(1);
  await page.reload();
  await expect(runs(page)).toHaveCount(1);
});

test("legacy source scope stays visible until explicitly cleared", async ({
  page,
}) => {
  const { runs: seededRuns } = await seeded(page);
  await page.goto("/w/settings/triggers?view=runs&cause=message");
  const filters = page.locator('[data-design="run-filters"]');
  const trigger = filters.getByRole("button", { name: "Trigger" });
  const outcome = filters.getByRole("button", { name: "Outcome" });
  const clearSource = filters.getByRole("button", { name: SOURCE_CLEAR });
  const schedule = runs(page).filter({ hasText: "Morning catch-up" });
  const choose = async (control: typeof trigger, option: string) => {
    await control.click();
    await page.getByRole("menuitem", { name: option, exact: true }).click();
  };

  await expect(clearSource).toBeVisible();
  await expect(runs(page)).toHaveCount(4);
  await expect(schedule).toHaveCount(0);
  await choose(trigger, ESCALATIONS);
  await choose(outcome, "Failed");
  await expect(runs(page)).toHaveCount(1);
  await choose(trigger, "All triggers");
  await choose(outcome, "All outcomes");
  await expect(trigger).toContainText("All triggers");
  await expect(outcome).toContainText("All outcomes");
  await expect(clearSource).toBeVisible();
  await expect(page).toHaveURL(SOURCE_URL);
  await expect(runs(page)).toHaveCount(4);

  await runs(page)
    .and(page.locator('[data-status="failed"]'))
    .getByRole("button")
    .click();
  await expect(details(page)).toBeVisible();
  await clearSource.press("Enter");
  await expect(page).not.toHaveURL(SOURCE_URL);
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("run") === seededRuns.failed
  );
  await expect(clearSource).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(filters.getByRole("button")).toHaveCount(2);
  await expect(runs(page)).toHaveCount(5);
  await expect(schedule).toBeVisible();
  await expect(details(page)).toBeVisible();
  await page.reload();
  await expect(details(page)).toBeVisible();
  await expect(runs(page)).toHaveCount(5);
});

test("keyboard close returns focus to the run row, including after reload", async ({
  page,
}) => {
  await seeded(page);
  await page.goto("/w/settings/triggers?view=runs&cause=message");
  const row = runs(page)
    .and(page.locator('[data-status="failed"]'))
    .getByRole("button");
  const close = details(page).getByRole("button", {
    name: "Close run details",
  });

  await row.press("Space");
  await expect(page).toHaveURL(DETAILS_URL);
  await close.press("Enter");
  await expect(details(page)).toHaveCount(0);
  await expect(row).toBeFocused();

  await page.keyboard.press("Space");
  await expect(page).toHaveURL(DETAILS_URL);
  await page.setViewportSize({ width: 900, height: 900 });
  await page.reload();
  await expect(close).toBeVisible();
  await close.press("Enter");
  await expect(details(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(DETAILS_URL);
  await expect(page).toHaveURL(SOURCE_URL);
  await expect(row).toBeFocused();
});

test("a failed run opens with its cause, a draft link and Retry", async ({
  page,
}) => {
  const { runs: seededRuns } = await seeded(page);
  await page.goto("/w/settings/triggers?view=runs");

  const failed = runs(page).and(page.locator('[data-status="failed"]'));
  const row = failed.getByRole("button");
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await row.click();
  await expect(page).toHaveURL(DETAILS_URL);
  await page.reload();
  const fix = details(page).locator('[data-design="run-fix"]');
  await expect(fix).toBeVisible();
  await expect(fix.locator("span").first()).toHaveText(DRAFTED);
  await expect(fix.getByRole("link", { name: "Open draft" })).toBeVisible();

  await expect(row).toHaveAttribute("aria-pressed", "true");
  await details(page)
    .getByRole("button", { name: "Close run details" })
    .click();
  await expect(fix).toHaveCount(0);
  await row.click();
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
  await page.goto("/w/settings/triggers?view=runs&cause=retry");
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
    .getByRole("button")
    .click();
  await details(page).getByRole("link", { name: "Open agent run" }).click();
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

import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { gmailControl, stackQuery } from "../support";
import { clearTriggers } from "../trigger-seed";

interface Key {
  readonly harness: string;
  readonly id: string;
  readonly shared: boolean;
}

interface RunModel extends Record<string, unknown> {
  readonly model: string | null;
  readonly model_fallback: string | null;
}

const OPUS = "claude-opus-5-5";
const PERSONAL_KEY = "Personal key, not available for team triggers";
const RUNS_TAB = /tab=runs/;
const PAUSED = "Paused · Claude Code key stopped working";

const api = async <T>(page: Page, path: string, body?: unknown) => {
  const response = await page.request.fetch(path, {
    method: body === undefined ? "GET" : "POST",
    ...(body === undefined ? {} : { data: body }),
  });
  expect(response.status(), await response.text()).toBeLessThan(300);
  return (await response.json()) as T;
};

const claudeKey = async (page: Page) => {
  const keys = await api<Key[]>(page, "/v1/agents/connections");
  return (
    keys.find(({ harness }) => harness === "claude") ??
    (await api<Key>(page, "/v1/agents/connections", {
      _tag: "PasteKey",
      key: "sk-ant-e2e-models",
      shared: false,
    }))
  );
};

const sharedFakeKey = async (page: Page) => {
  const keys = await api<Key[]>(page, "/v1/agents/connections");
  return (
    keys.find(({ harness, shared }) => harness === "fake" && shared) ??
    (await api<Key>(page, "/v1/agents/connections", {
      _tag: "PasteKey",
      key: "fake_e2e_key_shared",
      shared: true,
    }))
  );
};

const createTrigger = (
  page: Page,
  name: string,
  scope: "personal" | "team",
  agent: Record<string, unknown>
) =>
  api<{ id: string }>(page, "/v1/triggers", {
    agent: { _tag: "Connected", targetId: null, ...agent },
    name,
    prompt: "Summarise what shipped today.",
    scope,
    when: {
      sources: [
        {
          _tag: "Message",
          conditions: [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          ],
        },
      ],
    },
  });

const runModels = async (triggerId: string) =>
  (
    await stackQuery<RunModel>(
      "SELECT model, model_fallback FROM agent_runs WHERE trigger_id = $1 ORDER BY created_at DESC",
      [triggerId]
    )
  ).map(({ model, model_fallback }) => [model, model_fallback]);

const runNow = (page: Page, id: string) =>
  page.request.post(`/v1/triggers/${id}/run`);

const editPage = (page: Page, id: string, tab?: "runs") =>
  page.goto(`/settings/triggers/${id}${tab === undefined ? "" : "?tab=runs"}`);

const runRows = (page: Page) => page.locator('[data-design="trigger-run"]');

test.describe.configure({ mode: "serial", timeout: 180_000 });

test.beforeEach(async ({ page }) => {
  await page.goto("/settings/triggers");
  await gmailControl("/anthropic/e2e/reject", { reject: false });
  await clearTriggers(page);
});

for (const theme of ["light", "dark"] as const) {
  test(`an Opus trigger runs on Opus and history shows it · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const shot = (name: string) =>
      page.screenshot({ path: info.outputPath(`${name}-${theme}.png`) });
    const key = await claudeKey(page);
    const trigger = await createTrigger(page, "Shipped digest", "personal", {
      connectionId: key.id,
      model: OPUS,
    });

    await editPage(page, trigger.id);
    const chip = page.getByRole("button", { name: "Model" });
    await expect(chip).toContainText("Claude Code · Opus 5.5");
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
    await shot("edit-trigger-tab");

    await chip.click();
    const menu = page.locator('[data-design="agent-menu"]');
    await expect(
      menu.getByRole("menuitem", { name: "Opus 5.5" })
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Opus 5.5" }).getByLabel("Selected")
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Sonnet 5.5" })
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Haiku 5.5" })
    ).toBeVisible();
    await expect(menu.getByRole("searchbox")).toHaveCount(0);
    await shot("agent-picker");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Shipped digest actions" }).click();
    await page.getByRole("menuitem", { name: "Run now" }).click();
    await expect.poll(() => runModels(trigger.id)).toEqual([[OPUS, null]]);
    await expect
      .poll(async () =>
        ((await gmailControl("/anthropic/e2e/sessions")) as { model: string }[])
          .map(({ model }) => model)
          .includes(OPUS)
      )
      .toBe(true);

    await page.getByRole("tab", { name: "Runs" }).click();
    await expect(page).toHaveURL(RUNS_TAB);
    await expect(runRows(page).first()).toContainText("Opus 5.5");
    await expect(runRows(page).first()).toContainText("Run now");
    await shot("edit-runs-tab");

    await page.getByRole("tab", { name: "Trigger" }).click();
    await expect(page).not.toHaveURL(RUNS_TAB);
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  });
}

test("a removed model falls back to the default and history says so", async ({
  page,
}) => {
  const key = await claudeKey(page);
  const trigger = await createTrigger(page, "Old model", "personal", {
    connectionId: key.id,
    model: OPUS,
  });
  await stackQuery(
    "UPDATE triggers SET model = 'claude-opus-4' WHERE id = $1",
    [trigger.id]
  );
  expect((await runNow(page, trigger.id)).ok()).toBe(true);
  await expect
    .poll(() => runModels(trigger.id))
    .toEqual([["claude-sonnet-5-5", "claude-opus-4"]]);

  await editPage(page, trigger.id, "runs");
  const row = runRows(page).first();
  await expect(row).toContainText("Sonnet 5.5");
  await expect(row.locator('[data-design="model-fallback"]')).toHaveText(
    "default"
  );
});

for (const theme of ["light", "dark"] as const) {
  test(`team triggers grey out personal keys · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await ensureFakeKey(page);
    await claudeKey(page);
    const shared = await sharedFakeKey(page);
    const trigger = await createTrigger(page, "Team triage", "team", {
      connectionId: shared.id,
    });

    await editPage(page, trigger.id);
    await page.getByRole("button", { name: "Model" }).click();
    const personal = page
      .locator('[data-design="agent-menu"]')
      .getByRole("menuitem")
      .filter({ hasText: PERSONAL_KEY });
    await expect(personal.first()).toBeVisible();
    await expect(personal.first()).toHaveAttribute("aria-disabled", "true");
    await expect(personal.filter({ hasText: "Claude Code" })).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath(`agent-picker-team-${theme}.png`),
    });
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`a broken key pauses the trigger with Reconnect in the title row · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const key = await claudeKey(page);
    const trigger = await createTrigger(page, "Broken key", "personal", {
      connectionId: key.id,
    });
    await gmailControl("/anthropic/e2e/reject", { reject: true });
    await runNow(page, trigger.id);
    await expect
      .poll(async () =>
        (
          await stackQuery<{ paused_reason: string | null }>(
            "SELECT paused_reason FROM triggers WHERE id = $1",
            [trigger.id]
          )
        ).map(({ paused_reason }) => paused_reason)
      )
      .toEqual(["key_broken"]);
    await gmailControl("/anthropic/e2e/reject", { reject: false });

    await editPage(page, trigger.id, "runs");
    await expect(
      page.locator('[data-design="trigger-title-state"]')
    ).toHaveText(PAUSED);
    await expect(page.getByRole("button", { name: "Reconnect" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pause" })).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`edit-runs-paused-${theme}.png`),
    });
  });
}

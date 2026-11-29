import { expect, type Page, test } from "@playwright/test";
import { stackQuery } from "../support";

const HISTORY_URL = /\/settings\/triggers\/history/;
const RUN_URL = /\/agents\?run=arun_/;
const ANY = /.*/;
const TRIGGER_URL = /trigger=trg_/;
const NAME = "Checkout bugs";
const MESSAGE = "Checkout fails for EU cards";

const RESULTS = [
  {
    message: "Should refunds retry the webhook?",
    state: "needs_input",
    status: "Needs you",
    pill: "running",
  },
  {
    message: "Invoice totals round down",
    state: "review",
    status: "Idle",
    pill: "done",
  },
  {
    message: "Login loops on Safari [fail]",
    state: "failed",
    status: "Failed",
    pill: "failed",
  },
] as const;

interface Seeded {
  readonly runIds: readonly string[];
  readonly triggerId: string;
}

const seed = (page: Page, messages: readonly string[]) =>
  page.evaluate(
    async ({ messages, name }) => {
      const json = async <T>(path: string, init?: RequestInit) =>
        (await (
          await fetch(path, {
            credentials: "include",
            headers: { "content-type": "application/json" },
            ...init,
          })
        ).json()) as T;
      const triggers = await json<{ id: string }[]>("/v1/triggers");
      await Promise.all(
        triggers.map(({ id }) =>
          fetch(`/v1/triggers/${id}`, {
            method: "DELETE",
            credentials: "include",
          })
        )
      );
      const keys = await json<{ id: string; harness: string; mine: boolean }[]>(
        "/v1/agents/connections"
      );
      for (const key of keys.filter(({ mine }) => mine)) {
        await fetch(`/v1/agents/connections/${key.id}`, {
          method: "DELETE",
          credentials: "include",
        });
      }
      const key = await json<{ id: string }>("/v1/agents/connections", {
        method: "POST",
        body: JSON.stringify({
          _tag: "PasteKey",
          key: "fake_e2e_key_1234",
          shared: false,
        }),
      });
      const agent = { connectionId: key.id, targetId: "demo" };
      const created = await json<{ id: string }>("/v1/triggers", {
        method: "POST",
        body: JSON.stringify({
          name,
          scope: "personal",
          when: {
            _tag: "Message",
            conditions: [
              { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
            ],
          },
          agent: { _tag: "Connected", ...agent },
          prompt: "Find the cause and open a draft PR.",
        }),
      });
      const start = (prompt: string) =>
        json<{ id: string }>("/v1/agents/runs", {
          method: "POST",
          body: JSON.stringify({
            ...agent,
            prompt,
            source: { _tag: "Direct" },
            bound: false,
          }),
        });
      const runs: { id: string }[] = [];
      for (const prompt of messages) {
        runs.push(await start(prompt));
      }
      await start("A run nobody's trigger started");
      return { runIds: runs.map(({ id }) => id), triggerId: created.id };
    },
    { messages, name: NAME }
  ) as Promise<Seeded>;

const breakTrigger = (triggerId: string) =>
  stackQuery(
    "UPDATE triggers SET paused_reason = 'key_broken', notified_at = now() WHERE id = $1",
    [triggerId]
  );

const setup = async (page: Page, messages: readonly string[] = [MESSAGE]) => {
  await page.goto("/settings/triggers");
  const seeded = await seed(page, messages);
  await stackQuery("UPDATE agent_runs SET trigger_id = $1 WHERE id = ANY($2)", [
    seeded.triggerId,
    seeded.runIds,
  ]);
  return { runId: seeded.runIds[0] ?? "", ...seeded };
};

const row = (page: Page) =>
  page
    .locator('[data-design="triggers-table"]')
    .getByRole("row", { name: new RegExp(NAME) });

for (const theme of ["light", "dark"] as const) {
  test(`a key-revoked trigger shows Paused and Reconnect clears it · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const { triggerId } = await setup(page);
    await breakTrigger(triggerId);
    await page.reload();

    await expect(row(page)).toHaveAttribute("data-paused", "key_broken");
    await expect(row(page).getByText("Key revoked")).toBeVisible();
    await expect(row(page).getByText("Paused", { exact: true })).toBeVisible();
    await expect(row(page).getByRole("switch")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`paused-${theme}.png`) });

    await row(page).getByRole("button", { name: "Reconnect" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("API key").fill("fake_e2e_key_5678");
    await dialog.getByRole("button", { name: "Connect" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row(page)).not.toHaveAttribute("data-paused", ANY);
    await expect(
      page.getByRole("switch", { name: `${NAME} on` })
    ).toBeChecked();
    await page.reload();
    await expect(row(page).getByText("Key revoked")).toHaveCount(0);
  });

  test(`History lists only trigger runs and opens the run · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const { runId } = await setup(page);
    await page.reload();

    await page.getByRole("link", { name: "History" }).click();
    await expect(page).toHaveURL(HISTORY_URL);
    const history = page.locator('[data-design="trigger-history"]');
    const runs = history.locator('[data-design="trigger-run"]');
    await expect(runs).toHaveCount(1);
    await expect(runs.first()).toContainText(MESSAGE);
    await expect(runs.first()).toContainText(NAME);
    await expect(history).not.toContainText("A run nobody's trigger started");
    await page.screenshot({ path: info.outputPath(`history-${theme}.png`) });

    await runs
      .first()
      .getByRole("link", { name: `Open ${MESSAGE}` })
      .click();
    await expect(page).toHaveURL(RUN_URL);
    expect(page.url()).toContain(runId);
  });

  test(`History shows each run's status and result like the in-chat pill · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const { runIds } = await setup(
      page,
      RESULTS.map(({ message }) => message)
    );
    await expect
      .poll(async () =>
        (
          await stackQuery<{ state: string }>(
            "SELECT state FROM agent_runs WHERE id = ANY($1) ORDER BY state",
            [runIds]
          )
        ).map(({ state }) => state)
      )
      .toEqual(RESULTS.map(({ state }) => state).sort());
    await page.goto("/settings/triggers/history");
    const history = page.locator('[data-design="trigger-history"]');

    for (const { message, pill, state, status } of RESULTS) {
      const run = history.locator(
        `[data-design="trigger-run"][data-state="${state}"]`
      );
      await expect(run).toContainText(message);
      await expect(run.locator(`[data-run-status="${state}"]`)).toContainText(
        status
      );
      await expect(run.locator(`[data-ambient-pill="${pill}"]`)).toBeVisible();
    }
    await expect(
      history.locator('[data-run-status] [data-mark="failed"]')
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`results-${theme}.png`) });
  });
}

test("a trigger's History link filters to its runs", async ({ page }) => {
  await setup(page);
  await page.reload();
  await row(page)
    .getByRole("link", { name: `Edit ${NAME}` })
    .click();
  await expect(page.locator('[data-design="trigger-editor"]')).toBeVisible();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(TRIGGER_URL);
  await expect(
    page.locator('[data-design="trigger-history-chips"]')
  ).toContainText(NAME);
  await expect(
    page.locator('[data-design="trigger-history"] [data-design="trigger-run"]')
  ).toHaveCount(1);
});

import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");
const LIST_URL = /\/settings\/triggers$/;
const MINTLIFY = /Mintlify urgent/;
const BUGS = /Checkout bugs/;
const CUSTOMER_QUESTIONS = /Customer questions/;

const resetTriggers = (page: Page) =>
  page.evaluate(async () => {
    const triggers = (await (
      await fetch("/v1/triggers", { credentials: "include" })
    ).json()) as { id: string }[];
    await Promise.all(
      triggers.map(({ id }) =>
        fetch(`/v1/triggers/${id}`, {
          method: "DELETE",
          credentials: "include",
        })
      )
    );
  });

const openTriggers = async (page: Page) => {
  await page.goto("/settings/triggers");
  await resetTriggers(page);
  await ensureFakeKey(page);
  await page.reload();
};

const table = (page: Page) => page.locator('[data-design="triggers-table"]');

for (const theme of ["light", "dark"] as const) {
  test(`the empty table says so and a new trigger saves · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openTriggers(page);

    await expect(table(page).getByText("No triggers yet")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`empty-${theme}.png`) });

    await page.getByRole("button", { name: "New trigger" }).click();
    const editor = page.locator('[data-design="trigger-editor"]');
    await editor.getByLabel("Name").fill("Checkout bugs");
    await editor.getByText("+ condition").click();
    await page.getByRole("menuitem", { name: "Type" }).hover();
    await page.getByRole("menuitemcheckbox", { name: "Bug" }).click();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await editor.getByRole("button", { name: "Agent" }).click();
    await page.getByRole("menuitem", { name: "Scripted" }).click();
    await editor
      .getByLabel("Prompt")
      .fill("Find the cause and open a draft PR.");
    await page.screenshot({ path: info.outputPath(`editor-${theme}.png`) });
    await editor.getByRole("button", { name: "Save" }).click();

    await expect(page).toHaveURL(LIST_URL);
    const row = table(page).getByRole("row", { name: BUGS });
    await expect(row).toBeVisible();
    await expect(table(page).getByText("Just you")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`list-${theme}.png`) });
  });
}

const seedOffRule = (page: Page, name: string) =>
  page.evaluate(async (ruleName) => {
    const json = (path: string, init?: RequestInit) =>
      fetch(path, {
        credentials: "include",
        headers: { "content-type": "application/json" },
        ...init,
      }).then((response) => response.json());
    const keys: { id: string; harness: string }[] = await json(
      "/v1/agents/connections"
    );
    const key = keys.find(({ harness }) => harness === "fake");
    const created: { id: string } = await json("/v1/triggers", {
      method: "POST",
      body: JSON.stringify({
        name: ruleName,
        scope: "personal",
        when: {
          _tag: "Message",
          conditions: [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          ],
        },
        agent: { _tag: "Connected", connectionId: key?.id, targetId: "demo" },
        prompt: "Tell me when it's urgent.",
      }),
    });
    await json(`/v1/triggers/${created.id}/enabled`, {
      method: "PUT",
      body: JSON.stringify({ enabled: false }),
    });
  }, name);

const seedAgentRule = async (page: Page, name: string) => {
  const keys = await page.request.get("/v1/agents/connections");
  const fake = ((await keys.json()) as { id: string; harness: string }[]).find(
    ({ harness }) => harness === "fake"
  );
  const created = await page.request.post("/v1/agents/keys", {
    data: {
      name: `Suggests ${Date.now()}`,
      scopes: ["messages:read", "messages:write", "automations:write"],
    },
  });
  expect(created.status()).toBe(201);
  const { secret } = (await created.json()) as { secret: string };
  const response = await page.request.post("/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${secret}`,
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "triggers_create",
        arguments: {
          name,
          scope: "personal",
          when: {
            _tag: "Message",
            conditions: [
              { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
            ],
          },
          agent: {
            _tag: "Connected",
            connectionId: fake?.id,
            targetId: "demo",
          },
          prompt: "Tell me when it's urgent.",
        },
      },
    },
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { result: { isError?: boolean } };
  expect(body.result.isError ?? false).toBe(false);
};

test("your own rule switched off before it ran is not a suggestion", async ({
  page,
}) => {
  await openTriggers(page);
  await seedOffRule(page, "Mintlify urgent");
  await page.reload();

  const row = table(page).getByRole("row", { name: MINTLIFY });
  await expect(row).toHaveAttribute("data-off", "");
  await expect(row.getByText("Never")).toBeVisible();
  await expect(row.getByText("Suggested")).toHaveCount(0);
  await expect(
    row.getByRole("button", { name: "Turn on Mintlify urgent" })
  ).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`a rule an agent creates reads Suggested and turns on from its row · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await openTriggers(page);
    await seedAgentRule(page, "Mintlify urgent");
    await page.reload();

    const row = table(page).getByRole("row", { name: MINTLIFY });
    const turnOn = row.getByRole("button", { name: "Turn on Mintlify urgent" });
    const toggle = page.getByRole("switch", { name: "Mintlify urgent on" });
    await expect(row).toHaveAttribute("data-off", "");
    await expect(row.getByText("Suggested")).toBeVisible();
    await expect(turnOn).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await page.screenshot({
      path: join(BOARD_SHOTS, `146-2-suggested-${theme}.png`),
    });

    await turnOn.click();
    await expect(toggle).toBeChecked();
    await expect(turnOn).toHaveCount(0);
    await expect(row.getByText("Suggested")).toHaveCount(0);
    await page.reload();
    await expect(toggle).toBeChecked();
    await expect(row).not.toHaveAttribute("data-off", "");
  });
}

test("a trigger can be edited, switched off and deleted", async ({ page }) => {
  await openTriggers(page);
  await page.getByRole("button", { name: "New trigger" }).click();
  const editor = page.locator('[data-design="trigger-editor"]');
  const save = editor.getByRole("button", { name: "Save" });
  await editor.getByLabel("Name").fill("Questions");
  await expect(save).toBeDisabled();

  await editor.getByText("+ condition").click();
  await page.getByRole("menuitem", { name: "Type" }).hover();
  await page.getByRole("menuitemcheckbox", { name: "Question" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).click();
  await editor.getByLabel("Prompt").fill("Draft an answer.");
  await save.click();

  await expect(page).toHaveURL(LIST_URL);
  await table(page).getByRole("link", { name: "Edit Questions" }).click();
  await editor.getByLabel("Name").fill("Customer questions");
  await save.click();
  await expect(page).toHaveURL(LIST_URL);
  const toggle = page.getByRole("switch", { name: "Customer questions on" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(
    table(page).getByRole("row", { name: CUSTOMER_QUESTIONS })
  ).toHaveAttribute("data-off", "");

  await page
    .getByRole("button", { name: "Customer questions actions" })
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(table(page).getByText("No triggers yet")).toBeVisible();
});

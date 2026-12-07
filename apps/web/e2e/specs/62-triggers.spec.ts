import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { expectLoaded } from "../loaded";
import {
  clearTriggers,
  pickWhen,
  triggerPane,
  triggerRow,
} from "../trigger-seed";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");
const LIST_URL = /\/w\/settings\/triggers$/;
const PANE_URL = /\/w\/settings\/triggers\?trigger=trg_/;
const MINTLIFY = "Mintlify urgent";
const CREATE = /^Create/;

const openTriggers = async (page: Page) => {
  await page.goto("/w/settings/triggers");
  await clearTriggers(page);
  await ensureFakeKey(page);
  await page.reload();
};

const fakeAgent = async (page: Page) => {
  const keys = (await (
    await page.request.get("/v1/agents/connections")
  ).json()) as { id: string; harness: string }[];
  const fake = keys.find(({ harness }) => harness === "fake");
  return { _tag: "Connected", connectionId: fake?.id, targetId: "demo" };
};

const bugRule = (name: string, agent: unknown) => ({
  name,
  scope: "personal",
  when: {
    sources: [
      {
        _tag: "Message",
        conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
      },
    ],
  },
  agent,
  prompt: "Find the cause and open a draft PR.",
  routes: [],
});

const createRule = async (page: Page, name: string, enabled = true) => {
  const created = await page.request.post("/v1/triggers", {
    data: bugRule(name, await fakeAgent(page)),
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  if (!enabled) {
    await page.request.put(`/v1/triggers/${id}/enabled`, {
      data: { enabled: false },
    });
  }
  return id;
};

const seedAgentRule = async (page: Page, name: string) => {
  const created = await page.request.post("/v1/agents/keys", {
    data: {
      name: `Suggests ${Date.now()}`,
      scopes: ["messages:read", "messages:write", "automations:write"],
    },
  });
  expect(created.status()).toBe(201);
  const { secret } = (await created.json()) as { secret: string };
  const response = await page.request.post("/workspace/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${secret}`,
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "automation",
        arguments: {
          action: "create",
          draft: bugRule(name, await fakeAgent(page)),
        },
      },
    },
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { result: { isError?: boolean } };
  expect(body.result.isError ?? false).toBe(false);
};

for (const theme of ["light", "dark"] as const) {
  test(`the empty page turns a description into a first trigger · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openTriggers(page);
    const name = `When a bug is reported, find the cause · ${theme}`;
    await page.route("**/v1/triggers/describe", async (route) =>
      route.fulfill({
        json: {
          _tag: "Drafted",
          draft: bugRule(name, await fakeAgent(page)),
          notes: [],
        },
      })
    );

    const empty = page.locator('[data-design="triggers-empty"]');
    await expectLoaded(page, empty.getByLabel("Describe a trigger"));
    await page.screenshot({ path: info.outputPath(`empty-${theme}.png`) });

    await empty.getByLabel("Describe a trigger").fill(name);
    await expect(empty.getByRole("button", { name: CREATE })).toBeDisabled();
    await pickWhen(page, ["Slack", "Messages", "Any message"], empty);
    await empty.getByRole("button", { name: CREATE }).click();

    await expect(triggerRow(page, name)).toBeVisible();
    await expect(page.getByRole("tab", { name: "Triggers 1" })).toBeVisible();
    await expect(
      page.locator('[data-design="triggers-list"]').getByText("Just you")
    ).toBeVisible();
    await expect(
      triggerRow(page, name).locator('[data-design="trigger-status"]')
    ).toHaveText("No runs yet");
    await page.screenshot({ path: info.outputPath(`list-${theme}.png`) });
  });
}

test("your own rule switched off before it ran is not a suggestion", async ({
  page,
}) => {
  await openTriggers(page);
  await createRule(page, MINTLIFY, false);
  await page.reload();

  const row = triggerRow(page, MINTLIFY);
  await expect(row).toHaveAttribute("data-off", "");
  await expect(row.locator('[data-design="trigger-status"]')).toHaveText("Off");
  await expect(
    row.getByRole("button", { name: `Turn on ${MINTLIFY}` })
  ).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`a rule an agent creates reads Suggested and turns on from its row · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await openTriggers(page);
    await seedAgentRule(page, MINTLIFY);
    await page.reload();

    const row = triggerRow(page, MINTLIFY);
    const turnOn = row.getByRole("button", { name: `Turn on ${MINTLIFY}` });
    const toggle = row.getByRole("switch", { name: `${MINTLIFY} on` });
    await expect(row).toHaveAttribute("data-off", "");
    await expect(row.getByText("Suggested")).toBeVisible();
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

test("a trigger toggles, opens in its pane, edits and deletes", async ({
  page,
}) => {
  await openTriggers(page);
  await createRule(page, "Questions");
  await page.reload();

  const row = triggerRow(page, "Questions");
  const toggle = row.getByRole("switch", { name: "Questions on" });
  await expect(toggle).toBeChecked();
  const switchedOff = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().endsWith("/enabled")
  );
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await switchedOff;
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(row).toHaveAttribute("data-off", "");

  await row.getByRole("button", { name: "Open Questions" }).click();
  await expect(page).toHaveURL(PANE_URL);
  const pane = triggerPane(page);
  await expect(pane.getByText("Questions", { exact: true })).toBeVisible();
  await expect(row).toHaveAttribute("data-selected", "");
  await expect(pane.getByRole("switch", { name: "Questions on" })).toHaveCount(
    1
  );
  await pane.getByRole("button", { name: "Close trigger" }).click();
  await expect(pane).toHaveCount(0);
  await expect(page).toHaveURL(LIST_URL);

  await row.getByRole("button", { name: "Open Questions" }).click();
  await pane.getByRole("button", { name: "Questions actions" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(page.locator('[data-design="trigger-composer"]')).toBeVisible();
  await page.goto(`${page.url()}?detailed=true`);
  const editor = page.locator('[data-design="trigger-editor"]');
  await editor.getByLabel("Name").fill("Customer questions");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(LIST_URL);
  const renamed = triggerRow(page, "Customer questions");
  await expect(renamed).toBeVisible();

  await renamed
    .getByRole("button", { name: "Open Customer questions" })
    .click();
  await pane
    .getByRole("button", { name: "Customer questions actions" })
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Start from an example")).toBeVisible();
});

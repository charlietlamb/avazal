import { join } from "node:path";
import {
  expect,
  type Page,
  type Request,
  type Response,
  test,
} from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { pickWhen, triggerRow } from "../trigger-seed";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");

const DESCRIBE_URL = "**/v1/triggers/describe";
const TRIGGERS_URL = "**/v1/triggers";
const TRIGGERS_PATH = /\/v1\/triggers$/;
const LIST_URL = /\/w\/settings\/triggers$/;
const CREATE = /^Create/;

const AVAZAL = { _tag: "Avazal" } as const;
const WORDS = "Every weekday at 9, tell me what I missed";
const REFUSAL = "The Avazal agent isn't available yet.";

const draft = (agent: unknown = AVAZAL) => ({
  name: "Morning catch-up",
  scope: "personal",
  when: {
    sources: [
      {
        _tag: "Schedule",
        days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
        at: "09:00",
        reads: [],
      },
    ],
  },
  agent,
  prompt: WORDS,
  routes: [{ _tag: "Me" }],
});

const drafted = (agent?: unknown, unsupported: readonly string[] = []) => ({
  _tag: "Drafted",
  draft: draft(agent),
  notes: [],
  unsupported,
});

const CLARIFY = {
  _tag: "Clarify",
  question: "Which days at 9:00?",
  choices: ["Weekdays", "Every day", "Mondays"],
};

interface Reply {
  readonly json: unknown;
  readonly status?: number;
}

const describeWith = async (page: Page, replies: readonly Reply[]) => {
  const sent: Request[] = [];
  await page.route(DESCRIBE_URL, async (route) => {
    const reply = replies[Math.min(sent.length, replies.length - 1)];
    sent.push(route.request());
    await route.fulfill({ status: reply?.status ?? 200, json: reply?.json });
  });
  return sent;
};

const isCreate = (response: Response) =>
  TRIGGERS_PATH.test(new URL(response.url()).pathname) &&
  response.request().method() === "POST";

const fakeConnectionId = async (page: Page) => {
  const response = await page.request.get("/v1/agents/connections");
  const keys: { id: string; harness: string; mine: boolean }[] =
    await response.json();
  const fake = keys.find(({ harness, mine }) => harness === "fake" && mine);
  expect(fake).toBeDefined();
  return fake?.id;
};

const composer = (page: Page) =>
  page.locator('[data-design="trigger-composer"]');

const input = (page: Page) => composer(page).getByLabel("Describe a trigger");

const agentChip = (page: Page) =>
  composer(page).getByRole("button", { name: "Model", exact: true });

const createButton = (page: Page) =>
  composer(page).getByRole("button", { name: CREATE });

const type = async (page: Page, text: string) => {
  await input(page).click();
  await input(page).pressSequentially(text);
};

test.use({ timezoneId: "Europe/London" });

for (const theme of ["light", "dark"] as const) {
  test(`plain words fill the chip bar without being rewritten · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    const sent = await describeWith(page, [{ json: drafted() }]);
    await page.goto("/w/settings/triggers");
    await expect(input(page)).toBeVisible();
    await expect(createButton(page)).toBeDisabled();
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-empty-${theme}.png`),
    });

    await type(page, WORDS);

    await expect(agentChip(page)).not.toContainText("Avazal");
    await expect(input(page)).toHaveText(WORDS);
    await expect(createButton(page)).toBeDisabled();
    await pickWhen(page, ["Slack", "Messages", "Any message"]);
    await expect(createButton(page)).toBeEnabled();
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    expect(sent.at(-1)?.postDataJSON()).toEqual({
      text: WORDS,
      refs: [],
      scope: "personal",
    });
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-filled-${theme}.png`),
    });
  });

  test(`a request no route can do shows a can't-do-yet callout · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await describeWith(page, [
      { json: drafted(AVAZAL, ["forward email to channels"]) },
    ]);
    await page.goto("/w/settings/triggers");
    await type(page, `${WORDS}, and forward email to #eng`);

    const callout = composer(page)
      .getByRole("status")
      .filter({ hasText: "Can’t forward email to channels yet." });
    await expect(callout).toBeVisible();
    await expect(callout).toContainText(
      "You’ll get it as an Avazal message instead."
    );
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-cant-do-yet-${theme}.png`),
    });
    await page.keyboard.press("Escape");
    await callout.getByRole("button", { name: "Got it" }).click();
    await expect(callout).toHaveCount(0);
  });

  test(`a missing day asks one question and blocks Create · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await describeWith(page, [{ json: CLARIFY }]);
    await page.goto("/w/settings/triggers");
    await type(page, "at 9, send me what happened in #autumn-mintlify");
    await pickWhen(page, ["Slack", "Messages", "Any message"]);

    await expect(createButton(page)).toBeDisabled();
    await composer(page).locator('[data-design="create-hint"]').hover();
    await expect(page.locator('[data-design="create-tooltip"]')).toHaveText(
      CLARIFY.question
    );
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-clarify-${theme}.png`),
    });
  });
}

test("Create saves the words verbatim with the picked trigger and clears the box", async ({
  page,
}) => {
  await page.goto("/w/settings/triggers");
  await ensureFakeKey(page);
  const agent = {
    _tag: "Connected",
    connectionId: await fakeConnectionId(page),
    targetId: null,
  };
  await describeWith(page, [{ json: drafted(agent) }]);
  const words = `${WORDS} ${Date.now()}`;
  await page.reload();
  await type(page, words);
  await pickWhen(page, ["Slack", "Messages", "Any message"]);
  await expect(createButton(page)).toBeEnabled();

  const created = page.waitForResponse(isCreate);
  await createButton(page).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const body = response.request().postDataJSON();
  expect(body).toMatchObject({
    name: words,
    prompt: words,
    scope: "personal",
    agent: { _tag: "Connected", connectionId: agent.connectionId },
    when: {
      sources: [{ _tag: "Message", events: { _tag: "Any" }, conditions: [] }],
      fitsPrompt: false,
    },
    routes: [{ _tag: "Me" }],
  });

  await expect(triggerRow(page, words)).toBeVisible();
  await expect(input(page)).toHaveText("");

  const { id } = await response.json();
  await page.request.delete(`${response.url()}/${id}`);
});

test("Enter creates too", async ({ page }) => {
  await describeWith(page, [{ json: drafted() }]);
  await page.goto("/w/settings/triggers");
  await type(page, WORDS);
  await pickWhen(page, ["Slack", "Messages", "Any message"]);
  const created = page.waitForResponse(isCreate);
  await input(page).press("Enter");
  expect((await created).request().postDataJSON().prompt).toBe(WORDS);
});

test("Create shows the server's refusal inline and keeps the words", async ({
  page,
}) => {
  await describeWith(page, [{ json: drafted() }]);
  await page.route(TRIGGERS_URL, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 422,
          json: { _tag: "AgentUnavailable", message: REFUSAL },
        })
      : route.fallback()
  );
  await page.goto("/w/settings/triggers");
  await type(page, WORDS);
  await expect(agentChip(page)).not.toContainText("Avazal");
  await pickWhen(page, ["Slack", "Messages", "Any message"]);

  const refused = page.waitForResponse(isCreate);
  await createButton(page).click();
  expect((await refused).status()).toBe(422);

  await expect(composer(page).getByRole("alert")).toHaveText(REFUSAL);
  await expect(input(page)).toHaveText(WORDS);
});

test("the DM Edit link prefills, describes once and clears the param", async ({
  page,
}) => {
  const sent = await describeWith(page, [{ json: drafted() }]);
  await page.goto(`/w/settings/triggers?describe=${encodeURIComponent(WORDS)}`);

  await expect(input(page)).toHaveText(WORDS);
  await expect(createButton(page)).toBeDisabled();
  await expect(page).toHaveURL(LIST_URL);
  expect(sent).toHaveLength(1);

  await page.reload();
  await expect(input(page)).toHaveText("");
  expect(sent).toHaveLength(1);
});

test("an Avazal-agent rule shows Avazal on its row", async ({ page }) => {
  await page.route(TRIGGERS_URL, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: [
            {
              ...draft(),
              id: "trg_avazal",
              ownerId: "u_owner",
              enabled: true,
              paused: null,
              lastRunAt: null,
              sensitivity: "standard",
              suggested: false,
            },
          ],
        })
      : route.fallback()
  );
  await page.goto("/w/settings/triggers");

  const row = triggerRow(page, "Morning catch-up");
  await expect(row.locator('[data-design="trigger-chips"]')).toContainText(
    "Avazal"
  );
  await expect(row.getByText("Pick an agent")).toHaveCount(0);
});

test("DS-07 a rate-limited describe says when to try again", async ({
  page,
}) => {
  await describeWith(page, [
    {
      status: 429,
      json: {
        _tag: "RateLimited",
        message: "Too many requests right now",
        retryAfterSeconds: 42,
      },
    },
  ]);
  await page.goto("/w/settings/triggers");
  await type(page, WORDS);

  await expect(composer(page).getByRole("alert")).toHaveText(
    "Reading too many rules just now. Try again in 42s."
  );
});

test("a forbidden describe says triggers are off", async ({ page }) => {
  await describeWith(page, [
    { status: 403, json: { _tag: "Forbidden", message: "Forbidden" } },
  ]);
  await page.goto("/w/settings/triggers");
  await type(page, WORDS);

  await expect(composer(page).getByRole("alert")).toHaveText(
    "Triggers aren't on for this workspace yet."
  );
});

import { join } from "node:path";
import {
  expect,
  type Page,
  type Request,
  type Response,
  test,
} from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { triggerRow } from "../trigger-seed";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");

const DESCRIBE_URL = "**/v1/triggers/describe";
const TRIGGERS_URL = "**/v1/triggers";
const TRIGGERS_PATH = /\/v1\/triggers$/;
const LIST_URL = /\/settings\/triggers$/;
const CREATE = /^Create/;
const PUT = "PUT";
const SELECTED_TRIGGER = /\?trigger=/;

const AVAZAL = { _tag: "Avazal" } as const;
const WORDS = "Every weekday at 9, tell me what I missed";
const REFUSAL = "The Avazal agent isn't available yet.";

const draft = (agent: unknown = AVAZAL) => ({
  name: "Morning catch-up",
  scope: "personal",
  when: {
    _tag: "Schedule",
    days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    at: "09:00",
    reads: [],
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
  composer(page).getByRole("button", { name: "Agent", exact: true });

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
    await page.goto("/settings/triggers");
    await ensureFakeKey(page);
    await page.reload();
    await expect(input(page)).toBeVisible();
    await expect(createButton(page)).toBeDisabled();
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-empty-${theme}.png`),
    });

    await type(page, WORDS);

    await expect(agentChip(page)).toContainText("Scripted");
    await expect(input(page)).toHaveText(WORDS);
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
    await page.goto("/settings/triggers");
    await ensureFakeKey(page);
    const agent = {
      _tag: "Connected",
      connectionId: await fakeConnectionId(page),
      targetId: null,
    };
    await describeWith(page, [
      { json: drafted(agent, ["forward email to channels"]) },
    ]);
    await page.reload();
    await type(page, `${WORDS}, and forward email to #eng`);

    const callout = composer(page)
      .getByRole("status")
      .filter({ hasText: "Can’t forward email to channels yet." });
    await expect(callout).toBeVisible();
    await expect(callout).toContainText("Edit the rule to continue.");
    await expect(agentChip(page)).toContainText("Scripted");
    await expect(createButton(page)).toBeDisabled();
    const writes: Request[] = [];
    page.on("request", (request) => {
      if (
        TRIGGERS_PATH.test(new URL(request.url()).pathname) &&
        request.method() === "POST"
      ) {
        writes.push(request);
      }
    });
    await input(page).press("Enter");
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-cant-do-yet-${theme}.png`),
    });
    await expect(callout).toBeVisible();
    expect(writes).toHaveLength(0);
  });

  test(`a missing day asks one question and blocks Create · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await describeWith(page, [{ json: CLARIFY }]);
    await page.goto("/settings/triggers");
    await type(page, "at 9, send me what happened in the project channel");

    await expect(createButton(page)).toBeDisabled();
    const clarification = composer(page).getByRole("status");
    await expect(clarification).toContainText(CLARIFY.question);
    await expect(clarification).toContainText(
      "Options: Weekdays, Every day, Mondays."
    );
    await input(page).press("Enter");
    await expect(clarification).toBeVisible();
    await page.screenshot({
      path: join(BOARD_SHOTS, `p-4-0-clarify-${theme}.png`),
    });
  });
}

test("Create saves the words verbatim with the derived structure and clears the box", async ({
  page,
}) => {
  await page.goto("/settings/triggers");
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
    agent,
    when: draft().when,
    routes: [{ _tag: "Me" }],
  });

  await expect(triggerRow(page, words)).toBeVisible();
  await expect(input(page)).toHaveText("");

  const { id } = await response.json();
  await page.request.delete(`${response.url()}/${id}`);
});

test("Enter creates too", async ({ page }) => {
  await describeWith(page, [{ json: drafted() }]);
  await page.goto("/settings/triggers");
  await type(page, WORDS);
  const writes: Request[] = [];
  page.on("request", (request) => {
    if (
      TRIGGERS_PATH.test(new URL(request.url()).pathname) &&
      request.method() === "POST"
    ) {
      writes.push(request);
    }
  });
  await input(page).fill(`${WORDS} for me`);
  await expect(createButton(page)).toBeDisabled();
  await input(page).press("Enter");
  await expect(createButton(page)).toBeEnabled();
  expect(writes).toHaveLength(0);
  const created = page.waitForResponse(isCreate);
  await input(page).press("Enter");
  const response = await created;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON().prompt).toBe(`${WORDS} for me`);
  const { id } = await response.json();
  await page.request.delete(`${response.url()}/${id}`);
});

test("a prompt edit preserves references and rejects an unsupported source", async ({
  page,
}) => {
  const words = "Tell me about bugs in DMs";
  const refs = [
    {
      kind: "channel",
      id: "@dms",
      label: "DMs",
      start: words.indexOf("DMs"),
      end: words.length,
    },
  ];
  await page.goto("/settings/triggers");
  await ensureFakeKey(page);
  const agent = {
    _tag: "Connected",
    connectionId: await fakeConnectionId(page),
    targetId: null,
  };
  const original = {
    ...draft(agent),
    prompt: words,
    refs,
    when: {
      _tag: "Message",
      conditions: [{ fieldId: "where", op: { _tag: "Is", values: ["@dms"] } }],
    },
  };
  const created = await page.request.post("/v1/triggers", { data: original });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const endpoint = `/v1/triggers/${id}`;
  const path = `/settings/triggers/${id}`;
  const supported = `${words} and summarize them.`;
  const unsupported = "When a calendar event is canceled, send me a message";
  const question = "Calendar cancellations aren’t a supported trigger source.";
  const sent = await describeWith(page, [
    { json: { _tag: "Clarify", question, choices: [] } },
    {
      json: {
        ...drafted(agent),
        draft: { ...original, prompt: "Not the user’s words", refs: [] },
      },
    },
  ]);
  const writes: Request[] = [];
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname === endpoint &&
      request.method() === PUT
    ) {
      writes.push(request);
    }
  });

  try {
    await page.goto(path);
    await expect(input(page)).toHaveText(words);
    await expect(input(page).locator('[data-value="@dms"]')).toHaveText("DMs");
    const save = composer(page).getByRole("button", {
      name: "Save",
      exact: true,
    });
    await input(page).fill(unsupported);
    await expect(composer(page).getByRole("status")).toHaveText(question);
    await expect(save).toBeDisabled();
    await input(page).press("Enter");
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(input(page)).toHaveText(words);
    expect(writes).toHaveLength(0);

    await input(page).press("End");
    await page.keyboard.insertText(" and summarize them.");
    await expect(input(page)).toHaveText(supported);
    await expect(save).toBeEnabled();
    expect(sent.at(-1)?.postDataJSON()).toMatchObject({
      text: supported,
      refs,
    });
    const updated = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === endpoint &&
        response.request().method() === PUT
    );
    await save.click();
    expect((await updated).ok()).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.postDataJSON()).toMatchObject({
      prompt: supported,
      refs,
    });
    await expect(page).toHaveURL(SELECTED_TRIGGER);
    await page.goto(path);
    await page.reload();
    await expect(input(page)).toHaveText(supported);
    await expect(input(page).locator('[data-value="@dms"]')).toHaveText("DMs");
  } finally {
    await page.request.delete(endpoint);
  }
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
  await page.goto("/settings/triggers");
  await ensureFakeKey(page);
  await page.reload();
  await type(page, WORDS);
  await expect(agentChip(page)).toContainText("Scripted");

  const refused = page.waitForResponse(isCreate);
  await createButton(page).click();
  expect((await refused).status()).toBe(422);

  await expect(composer(page).getByRole("alert")).toHaveText(REFUSAL);
  await expect(input(page)).toHaveText(WORDS);
});

test("the DM Edit link prefills, describes once and clears the param", async ({
  page,
}) => {
  await page.goto("/settings/triggers");
  await ensureFakeKey(page);
  const loaded = Promise.withResolvers<void>();
  await page.route(TRIGGERS_URL, async (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    await loaded.promise;
    await route.fulfill({ json: [] });
  });
  const sent = await describeWith(page, [{ json: drafted() }]);
  await page.goto(`/settings/triggers?describe=${encodeURIComponent(WORDS)}`);

  try {
    await expect(
      page.getByText("Loading triggers", { exact: true })
    ).toBeVisible();
    expect(sent).toHaveLength(0);
  } finally {
    loaded.resolve();
  }
  await expect(input(page)).toHaveText(WORDS);
  await expect(createButton(page)).toBeEnabled();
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
  await page.goto("/settings/triggers");

  const row = triggerRow(page, "Morning catch-up");
  await expect(row.locator('[data-design="trigger-chips"]')).toContainText(
    "Avazal"
  );
  await expect(row.getByText("Pick an agent")).toHaveCount(0);

  await input(page).fill(
    "When a PR merges into main, link it to its matching Todo item."
  );
  await expect(
    page.getByRole("heading", { name: "New trigger" })
  ).toBeVisible();
  await expect(row).toBeHidden();
  await page.getByRole("button", { name: "Back to Triggers" }).press("Enter");
  await expect(input(page)).toHaveText("");
  await expect(input(page)).toBeFocused();
  await expect(row).toBeVisible();
  await expect(page.getByRole("tab", { name: "Runs" })).toBeVisible();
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
  await page.goto("/settings/triggers");
  await type(page, WORDS);

  await expect(composer(page).getByRole("alert")).toHaveText(
    "Reading too many rules just now. Try again in 42s."
  );
});

test("a forbidden describe says triggers are off", async ({ page }) => {
  await describeWith(page, [
    { status: 403, json: { _tag: "Forbidden", message: "Forbidden" } },
  ]);
  await page.goto("/settings/triggers");
  await type(page, WORDS);

  await expect(composer(page).getByRole("alert")).toHaveText(
    "Triggers aren't on for this workspace yet."
  );
});

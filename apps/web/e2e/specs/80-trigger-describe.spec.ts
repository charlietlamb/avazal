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
const NEW_URL = /\/settings\/triggers\/new\?draft=/;
const LIST_URL = /\/settings\/triggers$/;

const AVAZAL = { _tag: "Avazal" } as const;

const draft = (name: string, agent: unknown = AVAZAL) => ({
  name,
  scope: "personal",
  when: {
    _tag: "Schedule",
    days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    at: "09:00",
    reads: [],
  },
  agent,
  prompt:
    "Tell me what I missed since yesterday: asks waiting on me, threads I’m in, and anything new in customer channels.",
  routes: [],
});

const drafted = (name: string, agent?: unknown) => ({
  _tag: "Drafted",
  draft: draft(name, agent),
  notes: [],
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

const box = (page: Page) => page.locator('[data-design="describe-box"]');

const result = (page: Page) =>
  box(page).locator('[data-design="describe-result"]');

const input = (page: Page) => page.getByLabel("Describe a trigger");

const describeText = async (page: Page, text: string) => {
  await input(page).fill(text);
  await input(page).press("Enter");
};

test.use({ timezoneId: "Europe/London" });

for (const theme of ["light", "dark"] as const) {
  test(`plain words become one sentence to save or edit · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    const sent = await describeWith(page, [
      { json: drafted("Morning catch-up") },
    ]);
    await page.goto("/settings/triggers");
    await expect(input(page)).toBeVisible();
    await expect(result(page)).toHaveCount(0);
    await page.screenshot({
      path: join(BOARD_SHOTS, `261-2-empty-${theme}.png`),
    });

    await describeText(page, "every weekday at 9, tell me what I missed");

    await expect(box(page).getByText("Morning catch-up")).toBeVisible();
    await expect(box(page).getByText("Weekdays")).toBeVisible();
    await expect(
      box(page).getByText("Avazal", { exact: true }).filter({ visible: true })
    ).toBeVisible();
    await expect(box(page).getByText("Saves to Just you")).toBeVisible();
    await expect(box(page).getByRole("button", { name: "Save" })).toBeVisible();
    expect(sent.map((request) => request.postDataJSON())).toEqual([
      { text: "every weekday at 9, tell me what I missed" },
    ]);
    await page.screenshot({
      path: join(BOARD_SHOTS, `261-2-result-${theme}.png`),
    });
  });

  test(`an Avazal-agent rule shows Avazal in the Agent column · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.route(TRIGGERS_URL, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: [
              {
                ...draft("Morning catch-up"),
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
    await expect(row.getByText("Avazal runs")).toBeVisible();
    await expect(row.getByText("Pick an agent")).toHaveCount(0);
    await page.screenshot({
      path: join(BOARD_SHOTS, `261-2-table-avazal-${theme}.png`),
    });
  });

  test(`a missing day asks one question and a choice redescribes · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    const sent = await describeWith(page, [
      { json: CLARIFY },
      { json: drafted("Mintlify recap") },
    ]);
    await page.goto("/settings/triggers");
    await describeText(page, "at 9, send me what happened in #autumn-mintlify");

    const choices = box(page).getByRole("group", { name: CLARIFY.question });
    await expect(box(page).getByText(CLARIFY.question)).toBeVisible();
    await expect(choices.getByRole("button")).toHaveText(CLARIFY.choices);
    await page.screenshot({
      path: join(BOARD_SHOTS, `261-2-clarify-${theme}.png`),
    });

    await choices.getByRole("button", { name: "Weekdays" }).click();

    await expect(box(page).getByText("Mintlify recap")).toBeVisible();
    expect(sent.map((request) => request.postDataJSON())).toEqual([
      { text: "at 9, send me what happened in #autumn-mintlify" },
      { text: "at 9, send me what happened in #autumn-mintlify, Weekdays" },
    ]);
  });
}

test("describing again edits the drafted rule by sending it as current", async ({
  page,
}) => {
  const sent = await describeWith(page, [
    { json: drafted("Morning catch-up") },
    { json: drafted("Morning catch-up at 8") },
  ]);
  await page.goto("/settings/triggers");
  await describeText(page, "every weekday at 9, tell me what I missed");
  await expect(box(page).getByText("Morning catch-up")).toBeVisible();

  await describeText(page, "make it 8");

  await expect(box(page).getByText("Morning catch-up at 8")).toBeVisible();
  expect(sent[1]?.postDataJSON()).toEqual({
    text: "make it 8",
    current: draft("Morning catch-up"),
  });
});

test("a Clarify after a draft keeps the draft for the choice", async ({
  page,
}) => {
  const sent = await describeWith(page, [
    { json: drafted("Morning catch-up") },
    { json: CLARIFY },
    { json: drafted("Morning catch-up on weekdays") },
  ]);
  await page.goto("/settings/triggers");
  await describeText(page, "every weekday at 9, tell me what I missed");
  await expect(box(page).getByText("Morning catch-up")).toBeVisible();

  await describeText(page, "change the days");
  await box(page)
    .getByRole("group", { name: CLARIFY.question })
    .getByRole("button", { name: "Weekdays" })
    .click();

  await expect(
    box(page).getByText("Morning catch-up on weekdays")
  ).toBeVisible();
  expect(sent.map((request) => request.postDataJSON()).slice(1)).toEqual([
    { text: "change the days", current: draft("Morning catch-up") },
    { text: "change the days, Weekdays", current: draft("Morning catch-up") },
  ]);
});

test("Save creates the rule as described and clears the box", async ({
  page,
}) => {
  await page.goto("/settings/triggers");
  await ensureFakeKey(page);
  const agent = {
    _tag: "Connected",
    connectionId: await fakeConnectionId(page),
    targetId: null,
  };
  const name = `Described ${Date.now()}`;
  await describeWith(page, [{ json: drafted(name, agent) }]);
  await page.reload();
  await describeText(page, "every weekday at 9, tell me what I missed");

  const created = page.waitForResponse(isCreate);
  await box(page).getByRole("button", { name: "Save" }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toEqual(draft(name, agent));

  await expect(triggerRow(page, name)).toBeVisible();
  await expect(input(page)).toHaveValue("");
  await expect(box(page).getByText(name)).toHaveCount(0);

  const { id } = await response.json();
  await page.request.delete(`${response.url()}/${id}`);
});

test("Save shows the server's refusal inline and keeps the rule", async ({
  page,
}) => {
  await describeWith(page, [{ json: drafted("Morning catch-up") }]);
  await page.goto("/settings/triggers");
  await describeText(page, "every weekday at 9, tell me what I missed");

  const refused = page.waitForResponse(isCreate);
  await box(page).getByRole("button", { name: "Save" }).click();
  expect((await refused).status()).toBe(422);

  await expect(box(page).getByRole("alert")).toHaveText(
    "The Avazal agent isn't available yet."
  );
  await expect(box(page).getByText("Morning catch-up")).toBeVisible();
});

test("Edit opens the described rule in the editor without saving", async ({
  page,
}) => {
  await describeWith(page, [{ json: drafted("Morning catch-up") }]);
  const posts: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      TRIGGERS_PATH.test(new URL(request.url()).pathname)
    ) {
      posts.push(request.url());
    }
  });
  await page.goto("/settings/triggers");
  await describeText(page, "every weekday at 9, tell me what I missed");
  await box(page).getByRole("button", { name: "Edit" }).click();

  await expect(page).toHaveURL(NEW_URL);
  const editor = page.locator('[data-design="trigger-editor"]');
  await expect(editor.getByLabel("Name")).toHaveValue("Morning catch-up");

  const reopened = await page.context().newPage();
  await reopened.goto(page.url());
  await expect(
    reopened.locator('[data-design="trigger-editor"]').getByLabel("Name")
  ).toHaveValue("Morning catch-up");
  expect(posts).toEqual([]);
});

test("the DM Edit link prefills, describes once and clears the param", async ({
  page,
}) => {
  const sent = await describeWith(page, [
    { json: drafted("Morning catch-up") },
  ]);
  const words = "every weekday at 9, tell me what I missed";
  await page.goto(`/settings/triggers?describe=${encodeURIComponent(words)}`);

  await expect(box(page).getByText("Morning catch-up")).toBeVisible();
  await expect(input(page)).toHaveValue(words);
  await expect(page).toHaveURL(LIST_URL);
  expect(sent.map((request) => request.postDataJSON())).toEqual([
    { text: words },
  ]);

  await page.reload();
  await expect(input(page)).toHaveValue("");
  await expect(result(page)).toHaveCount(0);
  expect(sent).toHaveLength(1);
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
  await describeText(page, "every weekday at 9, tell me what I missed");

  await expect(box(page).getByRole("alert")).toHaveText(
    "Too many rules described just now. Try again in 42s."
  );
  await page.screenshot({
    path: join(BOARD_SHOTS, "261-2-rate-limited-light.png"),
  });
});

test("a forbidden describe says triggers are off and saves nothing", async ({
  page,
}) => {
  await describeWith(page, [
    { status: 403, json: { _tag: "Forbidden", message: "Forbidden" } },
  ]);
  await page.goto("/settings/triggers");
  await describeText(page, "every weekday at 9, tell me what I missed");

  await expect(box(page).getByRole("alert")).toHaveText(
    "Triggers aren't on for this workspace yet. Nothing was saved."
  );
  await expect(box(page).getByRole("button", { name: "Save" })).toHaveCount(0);
});

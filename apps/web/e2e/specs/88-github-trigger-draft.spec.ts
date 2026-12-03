import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { stackQuery } from "../support";
import { clearTriggers } from "../trigger-seed";

const PATH = "/settings/triggers";
const DESCRIBE = "**/v1/triggers/describe";
const PREVIEW = "**/v1/triggers/preview";
const CREATE = /^Create/;
const DRAFT = {
  installationId: "42",
  repositoryIds: ["77"],
  baseRefs: ["main"],
  projectScope: "product",
};
const TRIGGER_WRITE = /^\/v1\/triggers(?:$|\/(?!describe$|preview$))/;
const TODO_WRITE =
  /^\/v1\/(?:work(?:\/|$)|chat\/conversations\/[^/]+\/(?:lists|surfaces)(?:\/|$))/;
const SELECTOR = "recorded_merge_412";
const PROMPT = "When a PR merges into main, link it to its matching Todo item.";
const EVENT = "avazal/web #412 · Merged into main";
const SCOPE = "Preview uses your selections: avazal/web · main · Product.";

const prompt = (page: Page) => page.getByLabel("Describe a trigger");
const github = (page: Page) =>
  page.getByRole("button", { name: PROMPT, exact: true });
const pick = async (page: Page, button: string, item: string) => {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
};

const mockGithubDraft = async (page: Page) => {
  await page.route(DESCRIBE, async (route) => {
    const { currentGithub: draft } = route.request().postDataJSON();
    await route.fulfill({
      json: {
        _tag: "GithubDraft",
        draft,
        missing: Object.keys(DRAFT).filter((key) => !(key in draft)),
        options: {
          repositories: [
            {
              id: "77",
              installationId: "42",
              label: "avazal/web",
              baseRefs: ["main", "release"],
            },
          ],
          projects: [{ id: "product", label: "Product" }],
        },
        recordedMerges:
          Object.keys(draft).length === 4 && draft.baseRefs
            ? [
                {
                  selector: SELECTOR,
                  label: EVENT.replace("main", draft.baseRefs[0]),
                },
              ]
            : [],
      },
    });
  });
};

const watchWrites = (page: Page) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      request.method() !== "GET" &&
      (TRIGGER_WRITE.test(path) || TODO_WRITE.test(path))
    ) {
      writes.push(path);
    }
  });
  return writes;
};

test.beforeEach(async ({ page }) => {
  await page.goto(PATH);
  await clearTriggers(page);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`GitHub draft previews an authorized merge without saving · ${colorScheme}`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme });
    const requests: unknown[] = [];
    const writes = watchWrites(page);
    await mockGithubDraft(page);
    await page.route(PREVIEW, async (route) => {
      requests.push(route.request().postDataJSON());
      await route.fulfill({
        json: { outcome: "would-link", usesCredits: false },
      });
    });

    await page.goto(PATH);
    await github(page).click();
    await expect(prompt(page)).toHaveText(PROMPT);
    await expect(
      page.getByRole("heading", { name: "New trigger" })
    ).toBeVisible();
    const inferred = page.getByRole("region", { name: "Inferred from prompt" });
    const scope = page.getByRole("group", { name: "Scope selections" });
    await expect(inferred.getByText("GitHub · PR merged")).toBeVisible();
    await expect(inferred.getByRole("button")).toHaveCount(0);
    for (const name of ["Repository", "Base branch", "Task project"]) {
      await expect(
        scope.getByRole("button", { name, exact: true })
      ).toBeVisible();
    }
    await expect(
      scope.getByText("Installation name unavailable")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Run preview" })
    ).toBeDisabled();
    await pick(page, "Repository", "avazal/web");
    await pick(page, "Base branch", "main");
    await pick(page, "Task project", "Product");
    await expect(page.getByText(SCOPE, { exact: true })).toBeVisible();
    await pick(page, "Recent GitHub event", EVENT);
    await expect(
      page.getByRole("button", { name: "Recent GitHub event" })
    ).toHaveText(EVENT);
    await page.getByRole("button", { name: "Run preview" }).click();
    await expect(
      page.getByText("Would link a PR", { exact: true })
    ).toBeVisible();
    const result = page.locator('[aria-live="polite"]').filter({
      hasText: "Would link a PR",
    });
    await expect(result.locator('[data-tone="done"]')).toBeVisible();
    await expect(result).toHaveText("Would link a PR");
    expect(requests).toEqual([{ draft: DRAFT, selector: SELECTOR }]);
    await expect(prompt(page)).toHaveText(PROMPT);
    await expect(page.getByRole("button", { name: CREATE })).toHaveCount(0);
    await expect(
      page.getByText("GitHub triggers can’t be saved yet.", { exact: false })
    ).toBeVisible();
    await expect(
      page.getByText("Choose a recorded merge to preview.")
    ).toHaveCount(0);
    const edited = PROMPT.replace("into main", "into release");
    await prompt(page).fill(edited);
    await expect(
      page.getByText("Would link a PR", { exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Task project", exact: true })
    ).toHaveText("Product");
    await expect(
      page.getByRole("button", { name: "Base branch", exact: true })
    ).toHaveText("main");
    await expect(page.getByText(SCOPE, { exact: true })).toBeVisible();
    await pick(page, "Recent GitHub event", EVENT);
    await page.getByRole("button", { name: "Run preview" }).click();
    await expect(
      page.getByText("Would link a PR", { exact: true })
    ).toBeVisible();
    expect(requests).toEqual([
      { draft: DRAFT, selector: SELECTOR },
      { draft: DRAFT, selector: SELECTOR },
    ]);
    await expect(prompt(page)).toHaveText(edited);
    await page.screenshot({
      path: testInfo.outputPath(`github-draft-${colorScheme}.png`),
    });
    await prompt(page).press("Enter");
    expect(writes).toEqual([]);

    await page.getByRole("button", { name: "Back to Triggers" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Triggers", exact: true })
    ).toBeVisible();
    await expect(prompt(page)).toHaveText("");
    await expect(prompt(page)).toBeFocused();
    await github(page).click();
    await expect(prompt(page)).toHaveText(PROMPT);
    await page.reload();
    await expect(prompt(page)).toHaveText("");
    await expect(page.getByText("Would link a PR")).toHaveCount(0);
    await github(page).press("Tab");
    const dismiss = page.getByRole("button", {
      name: "Dismiss GitHub example",
    });
    await expect(dismiss).toBeFocused();
    await dismiss.press("Enter");
    await expect(prompt(page)).toBeFocused();
    await page.reload();
    await expect(prompt(page)).toBeVisible();
    await expect(github(page)).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

test("real authenticated HTTP stays unavailable without a reader", async ({
  page,
  playwright,
}) => {
  await page.goto(PATH);
  await github(page).click();
  await expect(
    page.getByText("GitHub preview unavailable", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Repository", exact: true })
  ).toBeDisabled();
  const input = { draft: DRAFT, selector: SELECTOR };
  const preview = await page.request.post("/v1/triggers/preview", {
    data: input,
  });
  expect(preview.status()).toBe(200);
  expect(await preview.json()).toEqual({
    outcome: "unavailable",
    usesCredits: false,
  });
  const invalid = await page.request.post("/v1/triggers/preview", {
    data: { ...input, draft: { ...DRAFT, baseRefs: ["*"] } },
  });
  expect(invalid.status()).toBe(400);
  const anonymous = await playwright.request.newContext({
    baseURL: page.url(),
    storageState: { cookies: [], origins: [] },
  });
  const denied = await anonymous.post("/v1/triggers/preview", { data: input });
  expect(denied.status()).toBe(401);
  await anonymous.dispose();
});

test("routes the event, not PRs mentioned in the action, and blocks mixed events", async ({
  page,
}) => {
  const slack =
    "Whenever someone posts in my DMs, summarize any PRs that merged.";
  const merges = [
    "When any new PR is merged, link it to its matching Todo item.",
    "When a PR merges and has passing checks, notify #engineering.",
    "When a PR merges, send a Slack DM or post a summary.",
    "When a PR merges, send me a Slack DM or post a summary in #engineering.",
    "When a PR merges send me a Slack DM or post a summary in #engineering.",
    "When a PR merges into main send me a Slack DM or post a summary in #engineering.",
    "When a PR merges into the main branch send me a Slack DM or post a summary in #engineering.",
    "When a PR merges into the main branch, send me a Slack DM or post a summary in #engineering.",
    "When a PR merges, then notify #engineering.",
    "When a PR merges, notify #engineering, or send me a DM.",
  ];
  const mixed = [
    "Whenever someone posts in my DMs or when any PRs are merged, summarize.",
    "When a PR is merged or #engineering gets a new Slack message, summarize.",
    "When a PR is merged or the #engineering channel receives a new Slack message, summarize.",
    "When a PR is merged or I get a new Slack DM, summarize.",
    "When the #engineering channel receives a new Slack message or a PR is merged, summarize.",
    "When I get a new Slack DM or a PR is merged, summarize.",
    "When a PR merges or production deploys, notify #engineering.",
    "When production deploys or a PR merges, notify #engineering.",
    "When a PR merges, or production deploys, notify #engineering.",
    "Notify #engineering when a PR merges, or production deploys.",
    "When a PR merges, send a Slack DM or post a summary when production deploys.",
    "Notify #engineering when a PR merges, or post a summary when production deploys.",
    "When a PR merges notify #engineering or when production deploys notify #releases.",
    "When a PR merges notify #engineering or every Friday send a summary.",
    "When a PR merges notify #engineering or production deploys notify #releases.",
    "When a PR merges, notify #engineering or production deploys notify #releases.",
    "When a PR merges, notify #engineering,\nor production deploys notify #releases.",
    "When production deploys notify #releases or when a PR merges notify #engineering.",
    "When a PR merges notify #engineering or on Fridays at 9 send a summary.",
    "On Fridays at 9 send a summary or when a PR merges notify #engineering.",
    "When a PR merges, notify #engineering or every Friday send a summary.",
    "When a PR merges notify #engineering or I get a new Slack DM notify #support.",
    "When a PR merges, notify #engineering or I get a new Slack DM notify #support.",
    "When a PR merges notify #engineering and when I get a Slack DM notify #support.",
    "When a PR merges, notify #engineering, or when production deploys, notify #releases.",
    "When a PR merges\nor production deploys, notify #engineering.",
    "When a PR merges,\nor production deploys, notify #engineering.",
    "When production deploys, or a PR merges, notify #engineering.",
  ];
  const question =
    "Which event should start this trigger? Describe one event at a time.";
  await ensureFakeKey(page);
  const keys = await page.request.get("/v1/agents/connections");
  const connections: { id: string; harness: string; mine: boolean }[] =
    await keys.json();
  const connection = connections.find(
    ({ harness, mine }) => harness === "fake" && mine
  );
  expect(connection).toBeDefined();
  const sent: unknown[] = [];
  const writes = watchWrites(page);
  const describeStarted = Promise.withResolvers<void>();
  const describeReady = Promise.withResolvers<void>();
  await page.route(DESCRIBE, async (route) => {
    const input = route.request().postDataJSON();
    sent.push(input);
    if (input.text !== slack) {
      await route.fallback();
      return;
    }
    describeStarted.resolve();
    await describeReady.promise;
    await route.fulfill({
      json: {
        _tag: "Drafted",
        draft: {
          name: "DM summaries",
          scope: "personal",
          when: {
            _tag: "Message",
            conditions: [
              { fieldId: "where", op: { _tag: "Is", values: ["@dms"] } },
            ],
          },
          agent: {
            _tag: "Connected",
            connectionId: connection?.id,
            targetId: null,
          },
          prompt: "Rewritten prompt",
          routes: [{ _tag: "Me" }],
        },
        notes: [],
        unsupported: [],
      },
    });
  });

  await page.goto(PATH);
  const create = page.getByRole("button", { name: CREATE });
  await prompt(page).fill(slack);
  await describeStarted.promise;
  await expect(create).toBeDisabled();
  await prompt(page).press("Enter");
  expect(writes).toEqual([]);
  describeReady.resolve();
  await expect(create).toBeEnabled();
  await expect(prompt(page)).toHaveText(slack);

  const persistedCounts = () =>
    stackQuery(`SELECT
      (SELECT count(*) FROM triggers) AS triggers,
      (SELECT count(*) FROM chat_task_rows) AS task_rows,
      (SELECT count(*) FROM work_item) AS work_items`);
  const beforePrompts = await persistedCounts();

  for (const text of merges) {
    const described = page.waitForResponse(
      (response) =>
        response.url().endsWith("/v1/triggers/describe") &&
        response.request().postDataJSON().text === text
    );
    await prompt(page).fill(text);
    expect(await (await described).json()).toMatchObject({
      _tag: "GithubDraft",
    });
    await expect(
      page.getByText("GitHub preview unavailable", { exact: true })
    ).toBeVisible();
    await expect(create).toHaveCount(0);
  }

  for (const text of mixed) {
    await prompt(page).fill(text);
    await expect(page.getByText(question, { exact: true })).toBeVisible();
    await expect(create).toBeDisabled();
    await prompt(page).press("Enter");
  }
  expect(sent).toEqual([
    { text: slack, refs: [], scope: "personal" },
    ...merges.map((text) => ({
      text,
      refs: [],
      scope: "personal",
      currentGithub: {},
    })),
  ]);
  expect(writes).toEqual([]);

  const apiInput = { refs: [], scope: "personal" };
  const bareMerge = await page.request.post("/v1/triggers/describe", {
    data: { ...apiInput, text: merges[0] },
  });
  expect(bareMerge.status()).toBe(200);
  expect(await bareMerge.json()).toMatchObject({
    _tag: "GithubDraft",
    options: null,
  });
  for (const text of mixed) {
    for (const currentGithub of [undefined, {}]) {
      const conflict = await page.request.post("/v1/triggers/describe", {
        data: { ...apiInput, text, currentGithub },
      });
      expect(conflict.status()).toBe(200);
      expect(await conflict.json()).toEqual({
        _tag: "Clarify",
        question,
        choices: [],
      });
    }
  }

  const ordinary = await page.request.post("/v1/triggers/describe", {
    data: { ...apiInput, text: slack, currentGithub: {} },
  });
  expect(ordinary.status()).toBe(200);
  expect(await ordinary.json()).not.toMatchObject({ _tag: "GithubDraft" });
  expect(await persistedCounts()).toEqual(beforePrompts);
});

test("discarded preview results do not reappear when returning to scope", async ({
  page,
}) => {
  await mockGithubDraft(page);
  const writes = watchWrites(page);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const requests: unknown[] = [];
  await page.route(PREVIEW, async (route) => {
    requests.push(route.request().postDataJSON());
    const first = requests.length === 1;
    if (first) {
      started.resolve();
      await release.promise;
    }
    await route.fulfill({
      json: { outcome: first ? "would-link" : "no-match", usesCredits: false },
    });
  });

  await page.goto(PATH);
  await github(page).click();
  await pick(page, "Repository", "avazal/web");
  await pick(page, "Base branch", "main");
  await pick(page, "Task project", "Product");
  await expect(page.getByText(SCOPE, { exact: true })).toBeVisible();
  await pick(page, "Recent GitHub event", EVENT);
  const run = page.getByRole("button", { name: "Run preview" });
  const oldOutcome = page.getByText("Would link a PR", { exact: true });
  await run.click();
  await started.promise;
  await expect(run).toBeDisabled();
  try {
    await pick(page, "Base branch", "release");
    await expect(
      page.getByText(SCOPE.replace("main", "release"), { exact: true })
    ).toBeVisible();
    const finished = page.waitForResponse(PREVIEW);
    release.resolve();
    expect((await finished).status()).toBe(200);
    await expect(oldOutcome).toHaveCount(0);
    await pick(page, "Base branch", "main");
    await expect(page.getByText(SCOPE, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Recent GitHub event" })
    ).toHaveText("Recent GitHub event");
    await expect(
      page.getByText("Choose a recorded merge to preview.")
    ).toBeVisible();
    await expect(run).toBeDisabled();
    await expect(oldOutcome).toHaveCount(0);
    expect(requests).toEqual([{ draft: DRAFT, selector: SELECTOR }]);
    await pick(page, "Recent GitHub event", EVENT);
    await run.click();
    await expect(
      page.getByText("No matching Todo item", { exact: true })
    ).toBeVisible();
    expect(requests).toEqual(
      Array.from({ length: 2 }, () => ({ draft: DRAFT, selector: SELECTOR }))
    );
    await expect(page.getByRole("button", { name: CREATE })).toHaveCount(0);
    await prompt(page).press("Enter");
    expect(writes).toEqual([]);
  } finally {
    release.resolve();
  }
});

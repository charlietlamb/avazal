import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";

const SHOTS = process.env.IN_CHAT_SHOTS;
const THEMES = ["light", "dark"] as const;
const CONVERSATION = /conversation=([^&]+)/;
const TRACKING = /\/v1\/assistant\/tracking(\?.*)?$/;
const FEATURES = /\/v1\/features$/;
const GENERAL = "Message #general";
const AGENT = "Scripted";
const PULL = {
  url: "https://github.com/acme/app/pull/1284",
  number: 1284,
  repo: "acme/app",
  merged: false,
};

type Row = Record<string, unknown>;

interface Ask {
  readonly conversationId: string;
  readonly id: string;
}

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

const started: string[] = [];

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test.afterEach(async ({ request }) => {
  for (const runId of started.splice(0)) {
    expect((await request.post(`/v1/agents/runs/${runId}/cancel`)).ok()).toBe(
      true
    );
  }
});

const openAsk = async (page: Page): Promise<Ask> => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  await expect(page).toHaveURL(CONVERSATION);
  const text = `Can someone fix the CSV export? ${crypto.randomUUID()}`;
  await nudge(page, text);
  const posted = page
    .locator("article[data-message]:not([data-message=''])")
    .filter({ hasText: text });
  await expect(posted).toHaveCount(1);
  return {
    conversationId: decodeURIComponent(
      CONVERSATION.exec(page.url())?.[1] ?? ""
    ),
    id: (await posted.getAttribute("data-message")) ?? "",
  };
};

const fakeTracking = async (page: Page) => {
  const state: { rows: Row[]; reads: string[] } = { rows: [], reads: [] };
  await page.route(TRACKING, (route) => {
    state.reads.push(route.request().url());
    return route.fulfill({ json: state.rows });
  });
  return state;
};

const rowOf = (ask: Ask, overrides: Row): Row => ({
  ref: { source: "chat", conversationId: ask.conversationId, id: ask.id },
  stage: "claimed",
  owner: "mem_priya",
  ownerName: "Priya Raman",
  working: false,
  ...overrides,
});

const article = (page: Page, ask: Ask) =>
  page.locator(`article[data-message="${ask.id}"]`);

const openThread = async (page: Page, ask: Ask) => {
  await page.goto(
    `/w/chat?${new URLSearchParams({ conversation: ask.conversationId, thread: ask.id })}`
  );
  await expect(threadPane(page)).toBeVisible();
};

const pillOf = (scope: Locator) => scope.locator("[data-ambient-pill]");

const nudge = async (page: Page, text: string) => {
  const input = composer(page, GENERAL);
  await input.click();
  await input.pressSequentially(text);
  await input.press("Enter");
  await expect(input).toHaveText("");
};

const expectPill = async (
  page: Page,
  ask: Ask,
  kind: string,
  label: string
) => {
  const copies = article(page, ask);
  const pills = pillOf(copies);
  await expect(copies.first()).toBeVisible();
  await expect(pills).toHaveCount(await copies.count());
  await expect(copies.locator("[data-run-card]")).toHaveCount(0);
  for (const pill of await pills.all()) {
    await expect(pill).toHaveAttribute("data-ambient-pill", kind);
    await expect(pill).toHaveText(label);
  }
};

const shoot = async (target: Page | Locator, name: string) => {
  if (SHOTS !== undefined) {
    await target.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const startRun = async (page: Page, ask: Ask) => {
  const keys: { id: string; mine: boolean }[] = await (
    await page.request.get("/v1/agents/connections")
  ).json();
  for (const key of keys.filter(({ mine }) => mine)) {
    await page.request.delete(`/v1/agents/connections/${key.id}`);
  }
  const key: { id: string } = await (
    await page.request.post("/v1/agents/connections", {
      data: { _tag: "PasteKey", key: "fake_e2e_key_1234", shared: false },
    })
  ).json();
  const run: { id: string } = await (
    await page.request.post("/v1/agents/runs", {
      data: {
        connectionId: key.id,
        targetId: "demo",
        prompt: "Can you find why CSV exports hang?",
        source: {
          _tag: "ChatThread",
          conversationId: ask.conversationId,
          threadRootId: ask.id,
          messageId: ask.id,
          label: "Priya's ask",
        },
        bound: false,
      },
    })
  ).json();
  started.push(run.id);
  return run.id;
};

const stepsFor = (runId: string) =>
  [
    { kind: "claimed", label: "Claimed · Priya", row: {} },
    { kind: "running", label: AGENT, row: { working: true } },
    { kind: "claimed", label: "PR #1284", row: { pullRequest: PULL } },
    {
      kind: "shipped",
      label: "PR #1284 · merged",
      row: { stage: "shipped", pullRequest: { ...PULL, merged: true } },
    },
    {
      kind: "told",
      label: "PR #1284 · told",
      row: { stage: "told", pullRequest: { ...PULL, merged: true } },
    },
  ].map((step) => ({ ...step, row: { ...step.row, runId } }));

test("E-21: one grey pill on the ask follows claim → run → PR → merged → told, live", async ({
  page,
}) => {
  const tracking = await fakeTracking(page);
  const ask = await openAsk(page);
  const steps = stepsFor(await startRun(page, ask));
  tracking.rows = [rowOf(ask, { stage: "open" })];
  await page.reload();
  await expect(article(page, ask)).toBeVisible();
  await expect(pillOf(article(page, ask))).toHaveCount(0);
  expect(tracking.reads.at(-1)).toContain(
    `conversationId=${encodeURIComponent(ask.conversationId)}`
  );

  for (const [index, step] of steps.entries()) {
    tracking.rows = [rowOf(ask, step.row)];
    await nudge(page, `tracking step ${index} ${Date.now()}`);
    await expectPill(page, ask, step.kind, step.label);
  }
  await expect(
    pillOf(article(page, ask)).getByRole("link", { name: "PR #1284 · told" })
  ).toHaveAttribute("href", PULL.url);
});

test("Draft waiting: Avazal's draft never replaces the reply you're typing", async ({
  page,
}) => {
  const tracking = await fakeTracking(page);
  const ask = await openAsk(page);
  tracking.rows = [
    rowOf(ask, {
      stage: "shipped",
      pullRequest: { ...PULL, merged: true },
      mine: true,
      draft: { draftId: "drf_e2e" },
    }),
  ];
  await page.reload();
  await expectPill(page, ask, "shipped", "PR #1284 · merged");

  await openThread(page, ask);
  const reply = composer(page, "Reply…");
  const mine = `Looking at the export now ${Date.now()}`;
  await reply.click();
  await reply.pressSequentially(mine);
  await expectPill(page, ask, "waiting", "Draft waiting");

  await nudge(page, `tracking refresh ${Date.now()}`);
  await expectPill(page, ask, "waiting", "Draft waiting");
  await expect(reply).toHaveText(mine);

  await reply.click();
  await reply.press("ControlOrMeta+a");
  await reply.press("Backspace");
  await expectPill(page, ask, "shipped", "PR #1284 · merged");
});

test("with the assistant off, chat never asks for tracking and shows no tracking pill", async ({
  page,
}) => {
  await page.route(FEATURES, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), assistant: false },
    });
  });
  const tracking = await fakeTracking(page);
  const ask = await openAsk(page);
  tracking.rows = [rowOf(ask, {})];
  await page.reload();
  await expect(article(page, ask)).toBeVisible();
  await expect(pillOf(article(page, ask))).toHaveCount(0);
  expect(tracking.reads).toHaveLength(0);
});

for (const theme of THEMES) {
  test(`screenshot: every pill state and draft waiting, ${theme}`, async ({
    page,
  }) => {
    test.skip(SHOTS === undefined, "set IN_CHAT_SHOTS=<dir> to capture");
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    const tracking = await fakeTracking(page);
    const ask = await openAsk(page);
    const runId = await startRun(page, ask);
    for (const [index, step] of stepsFor(runId).entries()) {
      tracking.rows = [rowOf(ask, step.row)];
      await nudge(page, `tracking shot ${index} ${Date.now()}`);
      await expectPill(page, ask, step.kind, step.label);
      await page.mouse.move(0, 0);
      await shoot(article(page, ask), `in-chat-${index}-${step.kind}-${theme}`);
    }
    await shoot(page, `in-chat-told-page-${theme}`);
    await page.request.post(`/v1/agents/runs/${runId}/answers`, {
      data: { questionId: "q0", answer: "Yes" },
    });
    tracking.rows = [
      rowOf(ask, {
        stage: "shipped",
        pullRequest: { ...PULL, merged: true },
        mine: true,
        draft: { draftId: "drf_e2e" },
        runId,
      }),
    ];
    await page.reload();
    await openThread(page, ask);
    const reply = composer(page, "Reply…");
    await reply.click();
    await reply.pressSequentially("Looking at the export now");
    await expectPill(page, ask, "waiting", "Draft waiting");
    await page.mouse.move(0, 0);
    await shoot(page, `in-chat-draft-waiting-${theme}`);
    await reply.press("ControlOrMeta+a");
    await reply.press("Backspace");
    await expectPill(page, ask, "shipped", "PR #1284 · merged");
  });
}

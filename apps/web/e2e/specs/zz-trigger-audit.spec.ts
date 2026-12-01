import { readFileSync, writeFileSync } from "node:fs";
import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { stackQuery } from "../support";
import { clearTriggers } from "../trigger-seed";

type Row = Record<string, unknown>;

interface Drafted {
  readonly draft?: Row;
  readonly id: string;
  readonly outcome: string;
  readonly text: string;
}

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

const OUT = "/tmp/audit/live.json";
const PARTNER = "U0PARTNER";
const BOT = "U0DEPLOY";
const CACHE_MS = 32_000;
const STATUS = {
  id: "Col1",
  name: "Status",
  type: "select",
  options: {
    choices: [
      { value: "OptTodo", label: "To do" },
      { value: "OptDoing", label: "In progress" },
      { value: "OptBlocked", label: "Blocked" },
      { value: "OptDone", label: "Done" },
    ],
  },
};
const TODOS = [
  ["Fix the login redirect", "OptTodo"],
  ["Fix the login redirect on mobile", "OptTodo"],
  ["Ship onboarding checklist", "OptTodo"],
  ["Write the parity report", "OptDone"],
  ["Onboarding", "OptTodo"],
  ["Fix export button", "OptBlocked"],
] as const;

const log: Row[] = [];
const note = (entry: Row) => {
  log.push({ at: new Date().toISOString(), ...entry });
  writeFileSync(OUT, JSON.stringify(log, null, 2));
};

const ids: Record<string, string> = {};
const lists: Record<string, SeededList> = {};
const triggers: Record<string, string> = {};
let api: APIRequestContext;
let secret = "";

const post = async (
  key: string,
  channel: string,
  text: string,
  user: string = SLACK.bob,
  extra: Row = {}
) => {
  const posted = await slackControl<{ ts: string }>("/post", {
    channel,
    text,
    user,
    ...extra,
  });
  note({
    kind: "post",
    key,
    channel,
    user,
    text: text.slice(0, 160),
    ts: posted.ts,
  });
  return posted.ts;
};

const substitute = (value: unknown): unknown => {
  if (typeof value === "string") {
    let out = value;
    for (const [from, to] of Object.entries(ids)) {
      out = out.split(from).join(to);
    }
    return out;
  }
  if (Array.isArray(value)) {
    return value.map(substitute);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, substitute(v)])
    );
  }
  return value;
};

const drafts = (): readonly Drafted[] =>
  JSON.parse(readFileSync("/tmp/audit/drafts.json", "utf8"));

const draftOf = (id: string) => {
  const found = drafts().find((row) => row.id === id);
  if (found?.draft === undefined) {
    throw new Error(`no draft for ${id}`);
  }
  return substitute(found.draft) as Row;
};

const create = async (key: string, draft: Row, extra: Row = {}) => {
  const body = { ...draft, ...extra };
  const response = await api.post("/v1/triggers", { data: body });
  const text = await response.text();
  note({
    kind: "create",
    key,
    status: response.status(),
    body: text.slice(0, 600),
  });
  if (response.status() < 300) {
    triggers[key] = (JSON.parse(text) as { id: string }).id;
  }
  return response.status();
};

const toggle = async (key: string, enabled: boolean) => {
  const id = triggers[key];
  if (id === undefined) {
    return;
  }
  const response = await api.put(`/v1/triggers/${id}/enabled`, {
    data: { enabled },
  });
  note({ kind: "toggle", key, enabled, status: response.status() });
};

const labelled = async (ts: readonly string[]) => {
  await expect
    .poll(
      async () =>
        (
          await stackQuery<{ n: string }>(
            "SELECT count(*) AS n FROM ambient_labels WHERE message_id = ANY($1)",
            [ts]
          )
        )[0]?.n,
      { timeout: 90_000 }
    )
    .toBe(String(ts.length))
    .catch(() =>
      note({ kind: "warn", what: "not every message labelled", ts })
    );
  await new Promise((done) => setTimeout(done, 12_000));
};

const snapshot = async (phase: string) => {
  const names = Object.fromEntries(
    Object.entries(triggers).map(([key, id]) => [id, key])
  );
  const runs = await stackQuery(
    "SELECT id, trigger_id, trigger_cause, state, match, deliveries, routes, reads, source, created_at FROM agent_runs WHERE trigger_id IS NOT NULL ORDER BY created_at"
  );
  const skips = await stackQuery(
    "SELECT trigger_id, reason, would_fire_at, fired, at FROM trigger_skips ORDER BY at"
  );
  const labels = await stackQuery(
    "SELECT message_id, conversation_id, type, type_p, source, answers FROM ambient_labels ORDER BY created_at"
  );
  const state = await stackQuery(
    "SELECT id, enabled, enabled_at, paused_reason, paused_until FROM triggers"
  );
  note({
    kind: "snapshot",
    phase,
    runs: runs.map((run) => ({
      ...run,
      trigger: names[String(run.trigger_id)],
    })),
    skips: skips.map((skip) => ({
      ...skip,
      trigger: names[String(skip.trigger_id)],
    })),
    labels,
    triggers: state.map((row) => ({ ...row, trigger: names[String(row.id)] })),
  });
  return { runs, skips };
};

const runsOf = async (key: string) =>
  stackQuery<{
    id: string;
    state: string;
    match: Row | null;
    deliveries: unknown;
    source: Row;
  }>(
    "SELECT id, state, match, deliveries, source FROM agent_runs WHERE trigger_id = $1 ORDER BY created_at",
    [triggers[key]]
  );

const asRun = async (runId: string, path: string, data: Row) => {
  const response = await api.post(path, {
    headers: { "x-api-key": secret, [RUN_HEADER]: runId },
    data,
  });
  const text = await response.text();
  note({
    kind: "agent-call",
    runId,
    path,
    data,
    status: response.status(),
    body: text.slice(0, 400),
  });
  return response.status();
};

const finish = async (runId: string) => {
  const events = await stackQuery<{ event: Row }>(
    "SELECT event FROM agent_run_events WHERE run_id = $1",
    [runId]
  ).catch(() => []);
  const asked = events.find(({ event }) => event?._tag === "Asked");
  const question = String(asked?.event?.questionId ?? "q0");
  const response = await api.post(`/v1/agents/runs/${runId}/answers`, {
    data: { questionId: question, answer: "No" },
  });
  note({ kind: "answer", runId, status: response.status() });
};

const cell = async (listKey: string, index: number) => {
  const list = lists[listKey];
  const cells = await slackControl<Readonly<Record<string, Row>> | null>(
    `/list-item?list=${list?.id}&item=${list?.itemIds[index]}`
  );
  return cells;
};

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 3_000_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  test.setTimeout(600_000);
  writeFileSync(OUT, "[]");
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/user", {
    id: PARTNER,
    name: "pat",
    realName: "Pat Partner",
    team: "T0PARTNER",
    email: "pat@acme.example",
  });
  await slackControl("/user", {
    id: BOT,
    name: "deploybot",
    realName: "Deploy bot",
    isBot: true,
  });
  await slackControl("/join", {
    channel: "C0PARTNER",
    user: PARTNER,
    silent: true,
  });
  await slackControl("/join", {
    channel: "C0GENERAL",
    user: BOT,
    silent: true,
  });
  const seedList = async (
    key: string,
    channel: string,
    title: string,
    schema: Row[],
    items: Row[]
  ) => {
    lists[key] = await slackControl<SeededList>("/list", {
      title,
      user: SLACK.bob,
      schema,
      items,
    });
    await slackControl("/tab", {
      channel,
      type: "list",
      fileId: lists[key]?.id,
      label: title,
    });
  };
  await seedList(
    "todos",
    "C0GENERAL",
    "Todos",
    [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      STATUS,
    ],
    TODOS.map(([text, option]) => ({
      fields: { Col0: { text }, Col1: { select: [option] } },
    }))
  );
  await seedList(
    "chores",
    "C0GENERAL",
    "Chores",
    [
      { id: "Col0", name: "Chore", type: "text", is_primary_column: true },
      { id: "Col2", name: "Done", type: "todo_completed" },
    ],
    [
      {
        fields: {
          Col0: { text: "Renew the domain" },
          Col2: { checkbox: false },
        },
      },
      {
        fields: { Col0: { text: "Order team swag" }, Col2: { checkbox: true } },
      },
    ]
  );
  await seedList(
    "features",
    "C0GENERAL",
    "Feature requests",
    [{ id: "Col0", name: "Request", type: "text", is_primary_column: true }],
    [{ fields: { Col0: { text: "Dark mode" } } }]
  );
  await seedList(
    "partner",
    "C0PARTNER",
    "Partner asks",
    [{ id: "Col0", name: "Ask", type: "text", is_primary_column: true }],
    [{ fields: { Col0: { text: "Quarterly review deck" } } }]
  );
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    {
      data: { mode: "all" },
    }
  );
  expect(imported.status()).toBeLessThan(300);
  const wanted: Record<string, string> = {
    C0GENERAL: "chcv_general",
    C0SECRET: "chcv_secret",
    C0PARTNER: "chcv_acme-partner",
    C0OUTSIDE: "chcv_acme-outside",
    C0RANDOM: "chcv_random",
    D0ALICEBOB: "chcv_dm",
  };
  await expect(async () => {
    const rows = await stackQuery<{ id: string; external_id: string }>(
      "SELECT id, external_id FROM chat_conversations WHERE external_id = ANY($1)",
      [Object.keys(wanted)]
    );
    for (const row of rows) {
      ids[wanted[row.external_id] ?? ""] = row.id;
    }
    expect(ids.chcv_general).toBeTruthy();
    expect(ids["chcv_acme-partner"]).toBeTruthy();
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  for (const [key, channel] of [
    ["todos", "C0GENERAL"],
    ["chores", "C0GENERAL"],
    ["features", "C0GENERAL"],
    ["partner", "C0PARTNER"],
  ] as const) {
    await slackControl("/share", {
      channel,
      fileId: lists[key]?.id,
      user: SLACK.bob,
    });
  }
  ids.L_TODOS = lists.todos?.id ?? "";
  ids.L_CHORES = lists.chores?.id ?? "";
  ids.L_FEATURES = lists.features?.id ?? "";
  ids.L_PARTNER = lists.partner?.id ?? "";
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${ids.chcv_general}&panel=list:${lists.todos?.id}`
  );
  await expect
    .poll(
      async () =>
        (
          await stackQuery<{ n: string }>(
            "SELECT count(*) AS n FROM chat_task_rows WHERE file_id = ANY($1)",
            [[ids.L_TODOS, ids.L_CHORES, ids.L_FEATURES, ids.L_PARTNER]]
          )
        )[0]?.n,
      { timeout: 120_000 }
    )
    .toBe("10")
    .catch(async () =>
      note({
        kind: "warn",
        what: "task rows",
        rows: await stackQuery(
          "SELECT file_id, item_id, done FROM chat_task_rows ORDER BY file_id"
        ),
      })
    );
  await clearTriggers(page);
  await ensureFakeKey(page);
  const keys = (await (
    await page.request.get("/v1/agents/connections")
  ).json()) as {
    id: string;
    harness: string;
  }[];
  ids.acred_scripted = keys.find(({ harness }) => harness === "fake")?.id ?? "";
  const minted = await page.request.post("/v1/agents/keys", {
    data: {
      name: `Audit ${Date.now()}`,
      scopes: [
        "tasks:read",
        "tasks:write",
        "messages:read",
        "messages:write",
        "lists:read",
      ],
    },
  });
  let mintedText = await minted.text();
  if (minted.status() >= 300) {
    const retry = await page.request.post("/v1/agents/keys", {
      data: {
        name: `Audit2 ${Date.now()}`,
        scopes: ["tasks:read", "tasks:write", "messages:write"],
      },
    });
    mintedText = await retry.text();
  }
  secret = (JSON.parse(mintedText) as { secret: string }).secret;
  note({
    kind: "setup",
    ids,
    owner: await stackQuery(
      "SELECT external_id FROM chat_accounts LIMIT 3"
    ).catch((error: Error) => error.message),
    taskRows: await stackQuery(
      "SELECT file_id, item_id, done, status FROM chat_task_rows ORDER BY file_id"
    ).catch((error: Error) => error.message),
  });
  await context.close();
});

test("phase A: describe drafts saved and run against messages", async ({
  page,
}) => {
  await page.goto("/settings/triggers");
  api = page.request;
  for (const row of drafts()) {
    note({
      kind: "describe",
      id: row.id,
      text: row.text,
      outcome: row.outcome,
    });
  }
  const phaseA = [
    "T01",
    "T02",
    "T03",
    "T04",
    "T06",
    "T07",
    "T11",
    "T12",
    "T13",
    "T14",
    "T20",
    "T21",
    "T22",
    "T23",
    "T25",
    "T26",
    "T31",
  ];
  const sensitivity: Record<string, string> = { T13: "strict" };
  const asking = ["T07", "T14", "T20", "T26"];
  for (const key of phaseA) {
    const draft = draftOf(key);
    await create(key, draft, {
      ...(sensitivity[key] === undefined
        ? {}
        : { sensitivity: sensitivity[key] }),
      ...(asking.includes(key)
        ? { prompt: `${String(draft.prompt)} Anything else?` }
        : {}),
    });
  }
  await create("T05", draftOf("T05"));
  await create("T08", draftOf("T08"));
  await create("T09", draftOf("T09"));
  await create("T19-raw", {
    name: "Todos from general raw",
    scope: "personal",
    when: {
      _tag: "Message",
      conditions: [
        { fieldId: "where", op: { _tag: "Is", values: [ids.chcv_general] } },
      ],
    },
    agent: {
      _tag: "Connected",
      connectionId: ids.acred_scripted,
      targetId: null,
    },
    prompt: "Update the todo.",
    routes: [
      {
        _tag: "List",
        conversationId: ids.chcv_general,
        listId: ids.L_TODOS,
        action: "update",
      },
    ],
  });
  await create("T29", draftOf("T29"));
  await toggle("T29", false);
  await create("T32", draftOf("T32"));
  await wait(CACHE_MS);

  const general = "C0GENERAL";
  const partner = "C0PARTNER";
  const posted: string[] = [];
  posted.push(
    await post("A1", general, "Checkout is broken, every submit returns a 500")
  );
  posted.push(
    await post(
      "A2",
      general,
      "The billing page is broken: invoices fail to load for everyone"
    )
  );
  posted.push(
    await post(
      "A3",
      general,
      "Shipping the release notes this afternoon, nothing else to report"
    )
  );
  posted.push(
    await post(
      "A4-bot",
      general,
      "Deploy #142 failed: migration timeout on step 3",
      BOT,
      {
        extra: {
          bot_id: "B0DEPLOY",
          subtype: "bot_message",
          username: "Deploy bot",
        },
      }
    )
  );
  posted.push(
    await post("A5", general, "Heads up, the deploy failed again on staging")
  );
  posted.push(
    await post(
      "A6",
      partner,
      "How do I update the card we use for billing?",
      PARTNER
    )
  );
  posted.push(
    await post(
      "A7-es",
      partner,
      "La factura de marzo está mal, ¿me cobraron dos veces?",
      PARTNER
    )
  );
  posted.push(
    await post(
      "A8",
      partner,
      "Your export is broken for our team, CSV downloads fail",
      PARTNER
    )
  );
  posted.push(
    await post(
      "A9",
      partner,
      "It would be great to have SSO support for the admin panel",
      PARTNER
    )
  );
  posted.push(
    await post(
      "A10-dm",
      "D0ALICEBOB",
      "What time is the board meeting tomorrow?"
    )
  );
  posted.push(await post("A11-dm", "D0ALICEBOB", "thanks!"));
  posted.push(
    await post(
      "A12-secret-owner",
      "C0SECRET",
      "Q4 numbers look soft, revenue is down 8% on plan",
      SLACK.alice
    )
  );
  posted.push(
    await post("A13", general, "Can we get a refund for the duplicate charge?")
  );
  posted.push(
    await post(
      "A14-long",
      general,
      `${"Long customer thread recap with lots of context about usage, onboarding and settings. ".repeat(55)}Bottom line: they want a refund for last month.`
    )
  );
  posted.push(await post("A15-emoji", general, "🎉🎉🎉"));
  posted.push(
    await post(
      "A16-thread",
      general,
      "Login is broken on Safari too",
      SLACK.bob,
      { threadTs: posted[0] }
    )
  );
  posted.push(
    await post(
      "A17-owner",
      general,
      "The export is broken again, CSV fails",
      SLACK.alice
    )
  );
  posted.push(
    await post("A18-random", "C0RANDOM", "The random channel bot is broken")
  );
  await labelled(posted.filter((ts) => ts !== posted[17]));
  await wait(10_000);
  await snapshot("A-fired");

  for (const key of ["T07", "T14", "T20", "T26"]) {
    for (const run of await runsOf(key)) {
      await asRun(run.id, "/v1/runs.update", {
        summary: `Audit report for ${key}: SSO support for the admin panel`,
        status: "done",
        outcomes: [],
      });
      await finish(run.id);
    }
  }
  for (const run of await runsOf("T02")) {
    await asRun(run.id, "/v1/messages.create", {
      conversation: run.source.conversationId,
      thread: run.source.threadRootId,
      text: "Thanks, we're looking into it.",
    });
  }
  for (const run of await runsOf("T01")) {
    await asRun(run.id, "/v1/messages.create", {
      conversation: run.source.conversationId,
      thread: run.source.threadRootId,
      text: "Draft-mode trigger trying to post directly.",
    });
  }
  for (const run of await runsOf("T11")) {
    await asRun(run.id, "/v1/messages.create", {
      conversation: run.source.conversationId,
      thread: run.source.threadRootId,
      text: "Likely cause: migration timeout.",
    });
  }
  await wait(20_000);
  const now = await api.post(`/v1/triggers/${triggers.T08}/run`);
  note({
    kind: "runNow",
    key: "T08",
    status: now.status(),
    body: (await now.text()).slice(0, 300),
  });
  await wait(15_000);
  await snapshot("A-delivered");
  note({
    kind: "drafts",
    rows: await stackQuery("SELECT * FROM chat_drafts").catch(
      (error: Error) => error.message
    ),
    lists: {
      features: await slackControl(
        `/list-item?list=${lists.features?.id}`
      ).catch(() => null),
    },
    history: await (await api.get("/v1/triggers/runs")).json(),
    skips: await (await api.get("/v1/triggers/skips")).json(),
    list: await (await api.get("/v1/triggers")).json(),
  });
  for (const key of phaseA) {
    await toggle(key, false);
  }
});

test("phase B: todo status updates", async ({ page }) => {
  await page.goto("/settings/triggers");
  api = page.request;
  const base = draftOf("T15");
  await create("B-std", {
    ...base,
    name: "Todo status standard",
    prompt: "Update its status to reflect this. Anything else?",
  });
  await create(
    "B-rel",
    {
      ...draftOf("T16"),
      name: "Todo status relaxed",
      prompt: "Update its status to reflect this. Anything else?",
    },
    { sensitivity: "relaxed" }
  );
  await create(
    "B-strict",
    {
      ...draftOf("T17"),
      name: "Todo status strict",
      prompt: "Update its status to reflect this. Anything else?",
    },
    { sensitivity: "strict" }
  );
  await create("B-chores", {
    ...draftOf("T18"),
    prompt: "Tick it off if it's done. Anything else?",
  });
  await wait(CACHE_MS);
  const g = "C0GENERAL";
  const ts: Record<string, string> = {};
  const say = async (key: string, text: string, extra: Row = {}) => {
    ts[key] = await post(key, g, text, SLACK.bob, extra);
  };
  await say("B1", "Fixed the login redirect on desktop, mobile still open");
  await say("B2", "login redirect fixed");
  await say("B3", "Onboarding is done");
  await say(
    "B4",
    "Shipping the onboarding checklist is in progress as of this morning"
  );
  await say("B6", "The export button is NOT fixed yet");
  await say("B7", "Write the parity report again, it's stale");
  await say(
    "B8",
    "Fixed the login redirect and shipped the onboarding checklist"
  );
  await say("B10", "Renewed the domain for another year");
  await say("B11", "Order team swag");
  await labelled(Object.values(ts));
  await wait(8000);
  await say("B5-reply", "Onboarding checklist shipped, it's done", {
    threadTs: ts.B4,
  });
  await slackControl("/edit", {
    channel: g,
    ts: ts.B6,
    text: "The export button is fixed now",
  });
  note({ kind: "edit", key: "B6", text: "The export button is fixed now" });
  await wait(30_000);
  await snapshot("B-fired");

  const stdRuns = await runsOf("B-std");
  const byMessage = (runs: Awaited<ReturnType<typeof runsOf>>, key: string) =>
    runs.find((run) => run.source?.messageId === ts[key]);
  const b4 = byMessage(stdRuns, "B4");
  const b6 = byMessage(stdRuns, "B6");
  const b1 = byMessage(stdRuns, "B1");
  const taskOf = (run: { match: Row | null } | undefined) =>
    String((run?.match?.item as Row | undefined)?.id ?? "");
  if (b4 !== undefined) {
    await asRun(b4.id, "/v1/tasks.update", {
      id: taskOf(b4),
      status: "In progress",
    });
    note({
      kind: "cell",
      after: "B4 In progress",
      cells: await cell("todos", 2),
    });
  }
  if (b6 !== undefined) {
    await asRun(b6.id, "/v1/tasks.update", { id: taskOf(b6), status: "Done" });
    note({
      kind: "cell",
      after: "B6 NOT fixed → Done allowed?",
      cells: await cell("todos", 5),
    });
    const other = `${ids.chcv_general}/${ids.L_TODOS}/${lists.todos?.itemIds[0]}`;
    await asRun(b6.id, "/v1/tasks.update", { id: other, status: "Done" });
    await asRun(b6.id, "/v1/tasks.update", {
      id: taskOf(b6),
      status: "To do",
      title: "renamed",
    });
  }
  if (b1 !== undefined) {
    note({ kind: "wrong-item", run: b1.id, matched: b1.match });
  }
  const chores = await runsOf("B-chores");
  for (const run of chores) {
    await asRun(run.id, "/v1/tasks.update", {
      id: taskOf(run),
      status: "Done",
    });
    await asRun(run.id, "/v1/tasks.update", { id: taskOf(run), done: true });
    note({
      kind: "cell",
      after: "chores done",
      cells: await cell("chores", 0),
    });
  }
  const rel = await runsOf("B-rel");
  const relB4 = byMessage(rel, "B4");
  if (relB4 !== undefined) {
    await asRun(relB4.id, "/v1/tasks.update", {
      id: taskOf(relB4),
      status: "Done",
    });
    await asRun(relB4.id, "/v1/comments.create", {
      target: taskOf(relB4),
      text: "Marked done from Slack",
    });
    note({
      kind: "cell",
      after: "two triggers on same item",
      cells: await cell("todos", 2),
    });
  }
  for (const run of [
    ...stdRuns,
    ...chores,
    ...rel,
    ...(await runsOf("B-strict")),
  ]) {
    await finish(run.id);
  }
  await wait(25_000);
  const after = await snapshot("B-delivered");
  const receipts = await stackQuery<{
    id: string;
    effect: Row;
    undone_at: string | null;
  }>(
    "SELECT id, run_id, effect, undone_at FROM ambient_receipts ORDER BY created_at"
  );
  note({ kind: "receipts", receipts });
  const first = receipts.find(({ effect }) => effect?._tag === "UpdateTask");
  if (first !== undefined) {
    const undone = await api.post(`/v1/ambient/receipts/${first.id}/undo`);
    note({
      kind: "undo",
      receipt: first.id,
      status: undone.status(),
      body: (await undone.text()).slice(0, 300),
    });
    await wait(5000);
    note({ kind: "cell", after: "undo", cells: await cell("todos", 2) });
  }
  note({
    kind: "history",
    runs: await (await api.get("/v1/triggers/runs")).json(),
    count: after.runs.length,
  });
  for (const key of ["B-std", "B-rel", "B-strict", "B-chores"]) {
    await toggle(key, false);
  }
});

test("phase C: hourly cap and disable", async ({ page }) => {
  await page.goto("/settings/triggers");
  api = page.request;
  await create("C-bob", { ...draftOf("T10"), name: "Bob in general (cap)" });
  await wait(CACHE_MS);
  const posted: string[] = [];
  for (let index = 1; index <= 8; index += 1) {
    posted.push(
      await post(`C${index}`, "C0GENERAL", `Deploy step ${index} finished`)
    );
  }
  posted.push(
    await post(
      "C-alice",
      "C0GENERAL",
      "Deploy step finished by me",
      SLACK.alice
    )
  );
  await labelled(posted);
  await snapshot("C-cap");
  await toggle("C-bob", false);
  await wait(CACHE_MS);
  const off = await post(
    "C-off",
    "C0GENERAL",
    "Posted while the trigger is off"
  );
  await labelled([off]);
  await toggle("C-bob", true);
  await wait(CACHE_MS + 10_000);
  await snapshot("C-disabled");
});

test("phase E: negation, senders, status, finished-run follow-up, daily cap", async ({
  page,
}) => {
  await page.goto("/settings/triggers");
  api = page.request;
  const scripted = {
    _tag: "Connected",
    connectionId: ids.acred_scripted,
    targetId: null,
  };
  const msg = (conditions: Row[]) => ({ _tag: "Message", conditions });
  const is = (fieldId: string, values: string[]) => ({
    fieldId,
    op: { _tag: "Is", values },
  });
  const isNot = (fieldId: string, values: string[]) => ({
    fieldId,
    op: { _tag: "IsNot", values },
  });
  const base = (name: string, when: Row, extra: Row = {}) => ({
    name,
    scope: "personal",
    when,
    agent: scripted,
    prompt: "Draft a reply. Anything else?",
    routes: [{ _tag: "Thread", mode: "draft" }],
    ...extra,
  });
  await create(
    "E-notsecret",
    base(
      "Bugs except secret (IsNot)",
      msg([is("type", ["bug"]), isNot("where", [ids.chcv_secret ?? ""])])
    )
  );
  await create(
    "E-notbob",
    base(
      "Bugs not from Bob (IsNot)",
      msg([
        is("type", ["bug"]),
        is("where", [ids.chcv_general ?? ""]),
        isNot("from", ["member:U0BOB"]),
      ])
    )
  );
  await create(
    "E-external",
    base("Customer messages", msg([is("from", ["external"])]))
  );
  await create(
    "E-org",
    base("Acme messages", msg([is("from", ["org:T0PARTNER"])]))
  );
  await create(
    "E-label",
    base("Escalations", msg([is("label", ["escalation"])]))
  );
  await create(
    "E-status",
    base(
      "Todo status (E)",
      msg([is("item", [`${ids.chcv_general}/${ids.L_TODOS}`])]),
      {
        prompt:
          "Did this message change where the todo stands? Update its status.",
        routes: [
          {
            _tag: "List",
            conversationId: ids.chcv_general,
            listId: ids.L_TODOS,
            action: "update",
          },
        ],
      }
    )
  );
  await create(
    "E-daily",
    base(
      "Alice in general (daily cap)",
      msg([
        is("where", [ids.chcv_general ?? ""]),
        is("from", ["member:U0ALICE"]),
      ])
    )
  );
  await wait(CACHE_MS);
  const posted: string[] = [];
  posted.push(
    await post(
      "E1-secret",
      "C0SECRET",
      "Login is broken for admins since the deploy",
      SLACK.alice
    )
  );
  posted.push(
    await post("E2-bob", "C0GENERAL", "Search is broken on the docs page")
  );
  posted.push(
    await post(
      "E3-alice",
      "C0GENERAL",
      "Uploads are broken since this morning",
      SLACK.alice
    )
  );
  posted.push(
    await post(
      "E4-partner",
      "C0PARTNER",
      "Your export is broken for our team, CSV downloads fail",
      PARTNER
    )
  );
  const notFixed = await post(
    "E5-notfixed",
    "C0GENERAL",
    "The export button is NOT fixed yet"
  );
  posted.push(notFixed);
  for (let index = 1; index <= 5; index += 1) {
    posted.push(
      await post(
        `E6-daily${index}`,
        "C0GENERAL",
        `Daily cap check number ${index} posted now`,
        SLACK.alice
      )
    );
  }
  await labelled(posted);
  await wait(10_000);
  await snapshot("E-fired");
  const [statusRun] = await runsOf("E-status");
  if (statusRun !== undefined) {
    const taskId = String((statusRun.match?.item as Row | undefined)?.id ?? "");
    note({ kind: "cell", after: "E5 before", cells: await cell("todos", 5) });
    await asRun(statusRun.id, "/v1/tasks.update", {
      id: taskId,
      status: "Done",
    });
    note({
      kind: "cell",
      after: "E5 NOT fixed -> Done",
      cells: await cell("todos", 5),
    });
    await finish(statusRun.id);
    await wait(15_000);
    note({
      kind: "run-state",
      key: "E-status",
      runs: await runsOf("E-status"),
    });
    const receipts = await stackQuery<{
      id: string;
      run_id: string;
      effect: Row;
    }>(
      "SELECT id, run_id, effect, undone_at FROM ambient_receipts WHERE run_id = $1",
      [statusRun.id]
    );
    note({ kind: "receipts", receipts });
    const update = receipts.find(({ effect }) => effect?._tag === "UpdateTask");
    if (update !== undefined) {
      const undone = await api.post(`/v1/ambient/receipts/${update.id}/undo`);
      note({
        kind: "undo",
        status: undone.status(),
        body: (await undone.text()).slice(0, 300),
      });
      await wait(5000);
      note({ kind: "cell", after: "E5 undo", cells: await cell("todos", 5) });
      const again = await api.post(`/v1/ambient/receipts/${update.id}/undo`);
      note({
        kind: "undo-twice",
        status: again.status(),
        body: (await again.text()).slice(0, 300),
      });
    }
    const reply = await post(
      "E7-reply",
      "C0GENERAL",
      "Update: the export button is fixed now, it's done",
      SLACK.bob,
      { threadTs: notFixed }
    );
    const fresh = await post(
      "E8-fresh",
      "C0GENERAL",
      "Update: the export button is fixed now, it's done"
    );
    await labelled([reply, fresh]);
    await wait(10_000);
    note({
      kind: "run-state",
      key: "E-status-after-followup",
      runs: await runsOf("E-status"),
    });
  }
  await snapshot("E-final");
  note({
    kind: "e-api",
    history: await (await api.get("/v1/triggers/runs")).json(),
    skips: await (await api.get("/v1/triggers/skips")).json(),
    list: await (await api.get("/v1/triggers")).json(),
  });
});

test("phase F: where-only, no-route and clock schedules", async ({ page }) => {
  await page.goto("/settings/triggers");
  api = page.request;
  const scripted = { _tag: "Connected", connectionId: ids.acred_scripted, targetId: null };
  const general = ids.chcv_general ?? "";
  const where = { _tag: "Message", conditions: [{ fieldId: "where", op: { _tag: "Is", values: [general] } }] };
  await create("F-every-draft", { name: "Every message in general", scope: "personal", when: where, agent: scripted, prompt: "Summarise it. Anything else?", routes: [{ _tag: "Thread", mode: "draft" }] });
  await create("F-every-noroute", { name: "Every message, DM me", scope: "personal", when: where, agent: scripted, prompt: "Send a DM to me with a summary. Anything else?", routes: [] });
  await create("F-every-omitted", { name: "Every message, routes omitted", scope: "personal", when: where, agent: scripted, prompt: "Summarise it. Anything else?" });
  const at = (offset: number) => {
    const date = new Date(Date.now() + offset * 60_000);
    return `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
  };
  const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  await create("F-digest", { name: "Digest of general", scope: "personal", when: { _tag: "Schedule", days, at: at(3), reads: [general] }, agent: scripted, prompt: "Post a digest of today's #general.", routes: [{ _tag: "Channel", conversationId: general, mode: "post" }] });
  await create("F-digest-noroute", { name: "Digest DM me", scope: "personal", when: { _tag: "Schedule", days, at: at(3), reads: [general] }, agent: scripted, prompt: "DM me a digest.", routes: [] });
  note({ kind: "schedule-state", rows: await stackQuery("SELECT id, name, next_run_at, enabled FROM triggers WHERE kind = 'schedule'").catch((error: Error) => error.message), now: new Date().toISOString() });
  await wait(CACHE_MS);
  const posted: string[] = [];
  const root = await post("F1", "C0GENERAL", "Shipped the new onboarding flow to everyone");
  posted.push(root);
  posted.push(await post("F2-ok", "C0GENERAL", "ok"));
  posted.push(await post("F3-emoji", "C0GENERAL", "🚀"));
  posted.push(await post("F4-short", "C0GENERAL", "shipped v2"));
  posted.push(await post("F5-reply", "C0GENERAL", "nice, congrats team", SLACK.alice, { threadTs: root }));
  posted.push(await post("F6-bot", "C0GENERAL", "Deploy #143 succeeded", BOT, { extra: { bot_id: "B0DEPLOY", subtype: "bot_message", username: "Deploy bot" } }));
  posted.push(await post("F7-owner", "C0GENERAL", "Reminder: retro at 3pm today", SLACK.alice));
  await labelled(posted);
  await wait(10_000);
  await snapshot("F-fired");
  for (const key of ["F-every-draft", "F-every-noroute", "F-every-omitted"]) {
    for (const run of await runsOf(key)) {
      await asRun(run.id, "/v1/runs.update", { summary: `Audit summary for ${key}`, status: "done", outcomes: [] });
      await finish(run.id);
    }
  }
  await wait(15_000);
  note({ kind: "f-after-answer", runs: await stackQuery("SELECT trigger_id, state, deliveries, routes FROM agent_runs WHERE trigger_id = ANY($1)", [[triggers["F-every-draft"], triggers["F-every-noroute"], triggers["F-every-omitted"]]]) });
  note({ kind: "f-receipts", rows: await stackQuery("SELECT r.run_id, r.effect FROM ambient_receipts r JOIN agent_runs a ON a.id = r.run_id WHERE a.trigger_id = ANY($1)", [[triggers["F-every-noroute"], triggers["F-every-draft"]]]) });
  await expect
    .poll(async () => (await stackQuery<{ n: string }>("SELECT count(*) AS n FROM agent_runs WHERE trigger_id = ANY($1)", [[triggers["F-digest"], triggers["F-digest-noroute"]]]))[0]?.n, { timeout: 330_000, intervals: [15_000] })
    .toBe("2")
    .catch(() => note({ kind: "warn", what: "schedules did not both fire on the clock" }));
  const digests = await stackQuery<{ id: string; trigger_id: string; state: string; reads: unknown; routes: unknown; deliveries: unknown; trigger_cause: string }>(
    "SELECT id, trigger_id, state, reads, routes, deliveries, trigger_cause FROM agent_runs WHERE trigger_id = ANY($1)",
    [[triggers["F-digest"], triggers["F-digest-noroute"]]]
  );
  note({ kind: "digest-runs", runs: digests, schedule: await stackQuery("SELECT id, name, next_run_at FROM triggers WHERE kind = 'schedule'") });
  for (const run of digests) {
    await asRun(run.id, "/v1/messages.create", { conversation: general, text: "Digest: onboarding flow shipped, v2 shipped, retro at 3pm." });
    await asRun(run.id, "/v1/runs.update", { summary: "Digest posted", status: "done", outcomes: [] });
    await finish(run.id);
  }
  await wait(15_000);
  note({ kind: "digest-after", runs: await stackQuery("SELECT trigger_id, state, deliveries FROM agent_runs WHERE trigger_id = ANY($1)", [[triggers["F-digest"], triggers["F-digest-noroute"]]]) });
  note({ kind: "f-api", history: await (await api.get("/v1/triggers/runs")).json(), skips: await (await api.get("/v1/triggers/skips")).json() });
});

test("phase D: four about-topics on one message", async ({ page }) => {
  await page.goto("/settings/triggers");
  api = page.request;
  const base = draftOf("T30");
  await toggle("C-bob", false);
  for (const topic of ["pricing", "security", "hiring", "churn"]) {
    await create(`D-${topic}`, {
      ...base,
      name: `About ${topic}`,
      when: {
        _tag: "Message",
        conditions: [
          { fieldId: "where", op: { _tag: "Is", values: [ids.chcv_general] } },
          { fieldId: "about", op: { _tag: "Contains", text: topic } },
        ],
      },
    });
  }
  await wait(CACHE_MS);
  const one = await post(
    "D1",
    "C0GENERAL",
    "This week: the pricing change, the security review, the hiring plan and churn numbers all need a look"
  );
  const two = await post(
    "D2",
    "C0GENERAL",
    "We need to talk about churn, three accounts cancelled this week"
  );
  await labelled([one, two]);
  await snapshot("D-about-cap");
});

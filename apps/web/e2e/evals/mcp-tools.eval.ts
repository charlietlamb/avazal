import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import { expect, type Page, test } from "@playwright/test";
import { mintKey } from "../agents";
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
import { type Episode, listTools, runAgent } from "./agent";
import {
  type Grader,
  LISTS,
  type Seed,
  TASKS,
  type TaskRow,
} from "./mcp-tasks";

const MODELS = (
  process.env.MCP_EVAL_MODELS ?? "claude-sonnet-5-5,claude-haiku-5-5"
).split(",");
const SETS = {
  workflow: "/workspace/mcp",
  operations: "/workspace/mcp?tools=operations",
};
const RUNS = Number(process.env.MCP_EVAL_RUNS ?? 3);
const CONCURRENCY = Number(process.env.MCP_EVAL_CONCURRENCY ?? 4);
const ONLY = process.env.MCP_EVAL_TASKS?.split(",");
const REPORT = fileURLToPath(
  new URL("../test-results/mcp-eval.json", import.meta.url)
);
const LIST_SCHEMA = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
];

type SetName = keyof typeof SETS;

interface Planned {
  readonly key: string;
  readonly model: string;
  readonly set: SetName;
  readonly task: (typeof TASKS)[number];
}

interface Outcome extends Episode {
  readonly error?: string;
  readonly heldOut: boolean;
  readonly key: string;
  readonly model: string;
  readonly passed: boolean;
  readonly set: SetName;
  readonly task: string;
}

const tasks = TASKS.filter(({ id }) => ONLY?.includes(id) ?? true);
const planned: readonly Planned[] = tasks
  .flatMap((task) =>
    MODELS.flatMap((model) =>
      (Object.keys(SETS) as SetName[]).flatMap((set) =>
        Array.from({ length: RUNS }, () => ({ task, model, set }))
      )
    )
  )
  .map((episode, index) => ({
    ...episode,
    key: `k${String(index).padStart(4, "0")}`,
  }));
const seeds = planned.flatMap(({ task, key }) =>
  task.seed ? [{ key, seed: task.seed(key) }] : []
);
const seeded = <K extends keyof Seed>(field: K) =>
  seeds.flatMap(({ key, seed }) =>
    (seed[field] ?? []).map((value) => ({ key, ...value }))
  ) as (NonNullable<Seed[K]>[number] & { key: string })[];

let account = "";
let secret = "";
const links = new Map<string, string>();
const listIds = new Map<string, string>();

const rest = async <A>(page: Page, path: string, input: object) => {
  const response = await page.request.post(`/workspace/v1/${path}`, {
    headers: { authorization: `Bearer ${secret}` },
    data: input,
  });
  if (!response.ok()) {
    throw new Error(`${path} ${response.status()}: ${await response.text()}`);
  }
  return (await response.json()) as A;
};

const seedLists = async () => {
  for (const title of LISTS) {
    const items = seeded("items").filter((item) => item.list === title);
    const { id } = await slackControl<{ id: string }>("/list", {
      title,
      user: SLACK.bob,
      schema: LIST_SCHEMA,
      items: [
        { fields: { Col0: { text: `${title} kickoff` } } },
        ...items.map((item) => ({
          fields: { Col0: { text: item.title } },
          comments:
            item.comment === undefined
              ? []
              : [{ user: SLACK.bob, text: item.comment }],
        })),
      ],
    });
    await slackControl("/tab", {
      channel: SLACK.general,
      type: "list",
      fileId: id,
      label: title,
    });
  }
};

const searchable = (page: Page, query: string) =>
  expect
    .poll(
      async () =>
        (
          await rest<{ items: { url?: string }[] }>(page, "messages.list", {
            account,
            query,
          })
        ).items[0]?.url ?? "",
      { timeout: SYNC_TIMEOUT_MS }
    )
    .not.toBe("");

const prepareWorld = async (page: Page) => {
  await slackControl("/consent-as", { user: SLACK.alice });
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.status()).toBeLessThan(300);
  secret = await mintKey(page, AGENT_SCOPES);
  account = workspaceId;
  for (const post of seeded("posts")) {
    await slackControl("/post", {
      channel: post.channel,
      user: post.user,
      text: post.text,
    });
  }
  for (const post of seeded("posts")) {
    await searchable(page, post.key);
    if (post.linked) {
      const { items } = await rest<{ items: { url: string }[] }>(
        page,
        "messages.list",
        { account, query: post.key }
      );
      links.set(post.key, items[0]?.url ?? "");
    }
  }
  for (const document of seeded("documents")) {
    await rest(page, "documents.create", {
      name: document.name,
      markdown: document.markdown,
    });
  }
  await expect
    .poll(
      async () => {
        const { items } = await rest<{
          items: { id: string; title: string }[];
        }>(page, "lists.list", { source: "slack", account });
        for (const { id, title } of items) {
          listIds.set(title, id);
        }
        return LISTS.every((title) => listIds.has(title));
      },
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe(true);
};

const graderFor = (page: Page, answer: string): Grader => {
  const history = (channel: string) =>
    slackControl<{ reactions: string[]; text: string; ts: string }[]>(
      `/history?channel=${channel}`
    );
  return {
    answer,
    history,
    replies: async (channel, text) => {
      const root = (await history(channel)).find((message) =>
        message.text.includes(text)
      );
      return root === undefined
        ? []
        : slackControl(`/replies?channel=${channel}&ts=${root.ts}`);
    },
    rest: (path, input) => rest(page, path, input),
    slackRequests: () => slackControl("/requests"),
    task: async (title) => {
      for (const [name, list] of listIds) {
        const { items } = await rest<{ items: Omit<TaskRow, "list">[] }>(
          page,
          "tasks.list",
          { list }
        );
        const task = items.find((item) => item.title === title);
        if (task !== undefined) {
          return { ...task, list: name };
        }
      }
      return;
    },
  };
};

const GRADE_ATTEMPTS = 8;

const settled = async (
  check: () => Promise<boolean>,
  attempt = 1
): Promise<boolean> => {
  const passed = await check().catch((error) => {
    if (attempt === GRADE_ATTEMPTS) {
      throw error;
    }
    return false;
  });
  if (passed || attempt === GRADE_ATTEMPTS) {
    return passed;
  }
  await new Promise((done) => setTimeout(done, 3000));
  return settled(check, attempt + 1);
};

const runEpisode = async (
  page: Page,
  tools: Readonly<Record<SetName, Awaited<ReturnType<typeof listTools>>>>,
  { task, key, model, set }: Planned
): Promise<Outcome> => {
  const base = {
    task: task.id,
    heldOut: task.heldOut ?? false,
    key,
    model,
    set,
  };
  const episode = await runAgent({
    page,
    secret: await mintKey(page, AGENT_SCOPES),
    model,
    endpoint: SETS[set],
    tools: tools[set],
    prompt: task.prompt(key, links),
  }).catch((error) => ({
    answer: "",
    calls: [],
    tokens: 0,
    error: `agent: ${error}`,
  }));
  const graded = await settled(() =>
    task.check(graderFor(page, episode.answer), key)
  ).then(
    (passed) => ({ passed }),
    (error) => ({ passed: false, error: `grader: ${error}` })
  );
  return { ...base, ...episode, ...graded };
};

let listTurn: Promise<unknown> = Promise.resolve();

const oneAtATime = <A>(run: () => Promise<A>) => {
  const result = listTurn.then(run);
  listTurn = result.catch(() => undefined);
  return result;
};

const pooled = async <A, B>(
  items: readonly A[],
  size: number,
  run: (item: A) => Promise<B>
) => {
  const results: B[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index] as A);
    }
  };
  await Promise.all(Array.from({ length: size }, worker));
  return results;
};

const summary = (
  outcomes: readonly Outcome[],
  tools: Readonly<Record<SetName, readonly unknown[]>>
) =>
  MODELS.flatMap((model) =>
    (Object.keys(SETS) as SetName[]).map((set) => {
      const rows = outcomes.filter(
        (row) => row.model === model && row.set === set
      );
      const rate = (subset: readonly Outcome[]) =>
        subset.filter(({ passed }) => passed).length / (subset.length || 1);
      return {
        model,
        set,
        tools: tools[set].length,
        passRate: rate(rows),
        tuning: rate(rows.filter(({ heldOut }) => !heldOut)),
        heldOut: rate(rows.filter(({ heldOut }) => heldOut)),
        tokens: rows.reduce((sum, row) => sum + row.tokens, 0),
        calls: rows.reduce((sum, row) => sum + row.calls.length, 0),
        episodes: rows.length,
      };
    })
  );

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs E2E_SLACK_PORT");
  test.skip(
    !process.env.EVAL_ANTHROPIC_API_KEY,
    "needs EVAL_ANTHROPIC_API_KEY"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  test.setTimeout(30 * 60_000);
  await seedLists();
  const context = await browser.newContext({ storageState: CHAT_STATE });
  await prepareWorld(await context.newPage());
  await context.close();
});

test("the workflow tools do at least as well as the operation tools for fewer tokens", async ({
  page,
}) => {
  test.setTimeout(0);
  await page.goto("/w");
  const tools = {
    workflow: await listTools(page, secret, SETS.workflow),
    operations: await listTools(page, secret, SETS.operations),
  };
  const outcomes = await pooled(planned, CONCURRENCY, (episode) =>
    episode.task.slackLists
      ? oneAtATime(() => runEpisode(page, tools, episode))
      : runEpisode(page, tools, episode)
  );
  const table = summary(outcomes, tools);
  writeFileSync(
    REPORT,
    JSON.stringify(
      {
        sizes: {
          workflow: JSON.stringify(tools.workflow).length,
          operations: JSON.stringify(tools.operations).length,
        },
        table,
        outcomes,
      },
      null,
      2
    )
  );
  console.table(table);
  for (const model of MODELS) {
    const [workflow, operations] = (["workflow", "operations"] as const).map(
      (set) => table.find((row) => row.model === model && row.set === set)
    );
    expect(workflow?.passRate).toBeGreaterThanOrEqual(
      operations?.passRate ?? 1
    );
    expect(workflow?.tokens).toBeLessThan(operations?.tokens ?? 0);
  }
});

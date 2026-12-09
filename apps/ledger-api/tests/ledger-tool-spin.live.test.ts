import { afterAll, expect } from "bun:test";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { AGENT_ALIVE_ROUTE } from "@avazal/ledger/agent/agent-host";
import { it } from "@avazal/testing/effect-test";
import {
  adminDatabaseUrl,
  adminQuery,
  TEST_DATABASE_PREFIX,
} from "@avazal/testing/test-database-config";
import { Duration, Effect, Option, Schedule } from "effect";
import pg from "pg";
import { Eve } from "../src/agent/eve";
import { AGENT_DEADLINES, type Watched } from "../src/agent/eve-watch";
import { Harness } from "./support/harness";
import { SPIN_TOOL } from "./support/harness-config";
import {
  ASKER,
  directMessage,
  installSlack,
  serveLedger,
  slackCalls,
  useAgent,
} from "./support/slack-agent";

const HEALTHY_MS = 200;
const SPUN_TOOL = "entities_get";

const adminUrl = Effect.runSync(adminDatabaseUrl);
const agentDatabaseName = `${TEST_DATABASE_PREFIX}agent_${randomBytes(4).toString("hex")}`;
const agentDatabase = adminUrl.replace(/\/[^/]*$/, `/${agentDatabaseName}`);
await Effect.runPromise(
  adminQuery(adminUrl, `CREATE DATABASE "${agentDatabaseName}"`)
);
Bun.spawnSync(
  [
    process.execPath,
    fileURLToPath(import.meta.resolve("@workflow/world-postgres/cli")),
  ],
  { env: { ...process.env, WORKFLOW_POSTGRES_URL: agentDatabase } }
);
afterAll(() =>
  Effect.runPromise(
    adminQuery(
      adminUrl,
      `DROP DATABASE IF EXISTS "${agentDatabaseName}" WITH (FORCE)`
    )
  )
);

interface ModelRequest {
  readonly stream?: boolean;
  readonly tools?: readonly { readonly name: string }[];
}

const CALL_TOOL = "eve__tool";

const toolUse = () => ({
  type: "tool_use",
  id: "toolu_spin",
  name: CALL_TOOL,
  input: {
    name: `ledger__${SPUN_TOOL}`,
    input: { ref: { kind: "subject", id: "spin:work" } },
  },
});

const sse = (events: readonly object[]) =>
  new Response(
    events
      .map((event) => {
        const { type } = event as { type: string };
        return `event: ${type}\ndata: ${JSON.stringify(event)}\n\n`;
      })
      .join(""),
    { headers: { "content-type": "text/event-stream" } }
  );

const toolCall = (stream: boolean) => {
  const message = {
    id: "msg_spin",
    type: "message",
    role: "assistant",
    model: "claude-fake",
    stop_reason: "tool_use",
    usage: { input_tokens: 1, output_tokens: 1 },
  };
  if (!stream) {
    return Response.json({ ...message, content: [toolUse()] });
  }
  const { input, ...block } = toolUse();
  return sse([
    { type: "message_start", message: { ...message, content: [] } },
    {
      type: "content_block_start",
      index: 0,
      content_block: { ...block, input: {} },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: {
        type: "input_json_delta",
        partial_json: JSON.stringify(input),
      },
    },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: "tool_use" },
      usage: { output_tokens: 1 },
    },
    { type: "message_stop" },
  ]);
};

const toolsOffered: string[][] = [];
let toolCalledAt = 0;
const model = Bun.serve({
  port: 0,
  idleTimeout: 255,
  fetch: async (request) => {
    const body = (await request.json()) as ModelRequest;
    const names = (body.tools ?? []).map(({ name }) => name);
    toolsOffered.push(names);
    if (!names.includes(CALL_TOOL) || toolsOffered.length > 1) {
      return new Promise<Response>(() => undefined);
    }
    toolCalledAt = Date.now();
    return toolCall(body.stream === true);
  },
});

useAgent(`${import.meta.dir}/../.output/server/index.mjs`);
Object.assign(process.env, {
  ANTHROPIC_API_KEY: "sk-spin-fake",
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${model.port}/v1`,
  AGENT_DATABASE_URL: agentDatabase,
  AGENT_TURN_DEADLINE: "60 seconds",
  [SPIN_TOOL]: SPUN_TOOL,
});

const agentPids = () =>
  Bun.spawnSync([
    "pgrep",
    "-P",
    String(process.pid),
    "-f",
    "ledger-eve-process.ts",
  ])
    .stdout.toString()
    .trim()
    .split("\n")
    .filter(Boolean);

const cpuOf = (pids: readonly string[]) =>
  Bun.spawnSync([
    "ps",
    "-o",
    "pid=,pcpu=,args=",
    "-p",
    [process.pid, ...pids].join(","),
  ])
    .stdout.toString()
    .trim();

const runs = Effect.promise(async () => {
  const client = new pg.Client({ connectionString: agentDatabase });
  await client.connect();
  const { rows } = await client.query<{ id: string; status: string }>(
    "select id, status from workflow.workflow_runs"
  );
  await client.end();
  return rows;
});

it.live(Harness, 240_000)("a ledger tool that never returns", (it) => {
  it.effect(
    "spins only the agent process, which is killed while /healthz stays fast",
    () =>
      Effect.gen(function* () {
        yield* installSlack;
        const ledger = yield* serveLedger;
        const eve = Option.getOrThrow(yield* Eve);
        const watched = Effect.tryPromise(() =>
          eve
            .fetch(new Request(`http://agent${AGENT_ALIVE_ROUTE}`))
            .then((response) => response.json() as Promise<Watched[]>)
        );
        const poll = Schedule.spaced("250 millis").pipe(
          Schedule.upTo("60 seconds")
        );
        yield* watched.pipe(Effect.retry(poll));
        const [spinning] = agentPids();

        const api = Bun.serve({ port: 0, fetch: (request) => ledger(request) });
        yield* Effect.addFinalizer(() => Effect.promise(() => api.stop()));

        const askedAt = slackCalls.length;
        yield* directMessage(ledger, ASKER, "open the spin work item");
        const openedAt = Date.now();

        const latencies: number[] = [];
        let cpu = "";
        let respawned: string[] = [];
        const deadline =
          openedAt + Duration.toMillis(AGENT_DEADLINES.startup) * 2;
        while (Date.now() < deadline) {
          const started = performance.now();
          const response = yield* Effect.promise(() =>
            fetch(`http://127.0.0.1:${api.port}/healthz`)
          );
          latencies.push(performance.now() - started);
          expect(response.status).toBe(200);
          if (
            cpu === "" &&
            toolCalledAt > 0 &&
            Date.now() - toolCalledAt > 3000
          ) {
            cpu = cpuOf(agentPids());
          }
          respawned = agentPids();
          if (
            toolCalledAt > 0 &&
            respawned.length > 0 &&
            !respawned.includes(spinning ?? "")
          ) {
            break;
          }
          yield* Effect.sleep("200 millis");
        }
        const killedAfterToolMs = Date.now() - toolCalledAt;
        const settled = yield* runs.pipe(
          Effect.filterOrFail((found) =>
            found.every(({ status }) => status === "cancelled")
          ),
          Effect.retry(poll),
          Effect.orElse(() => runs)
        );
        const sorted = latencies.toSorted((a, b) => a - b);
        const posts = slackCalls
          .slice(askedAt)
          .filter(({ method }) => method.startsWith("chat."));
        console.log({
          modelCalls: toolsOffered.length,
          healthz: {
            samples: sorted.length,
            p50Ms: sorted[Math.floor(sorted.length / 2)]?.toFixed(1),
            p99Ms: sorted[Math.floor(sorted.length * 0.99)]?.toFixed(1),
            maxMs: sorted.at(-1)?.toFixed(1),
          },
          cpuWhileSpinning: cpu,
          spinning,
          respawned,
          killedAfterToolMs,
          runs: settled,
          posts: posts.length,
        });

        expect(toolsOffered.length).toBe(1);
        expect(sorted.at(-1)).toBeLessThan(HEALTHY_MS);
        expect(respawned).not.toContain(spinning);
        expect(killedAfterToolMs).toBeLessThan(
          Duration.toMillis(AGENT_DEADLINES.stall) + 5000
        );
        expect(settled.map(({ status }) => status)).toEqual(["cancelled"]);
        expect(posts).toEqual([]);
      }).pipe(Effect.scoped)
  );
});

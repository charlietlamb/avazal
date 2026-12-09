import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { AGENT_ALIVE_ROUTE } from "@avazal/ledger/agent/agent-host";
import { TOKEN_BUDGET } from "@avazal/ledger/api/budget";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { personOf } from "@avazal/ledger/schema/person-of";
import {
  SlackConnections,
  SlackConnectionsLive,
} from "@avazal/ledger/sources/slack/store/slack-connections";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either, Fiber, Option, Redacted, Schedule } from "effect";
import { Eve } from "../src/agent/eve";
import type { Watched } from "../src/agent/eve-watch";
import { agentPids, createAgentDatabase } from "./support/agent-database";
import { Admin } from "./support/auth-tables";
import { seedBenchOrg } from "./support/bench-org";
import { Harness } from "./support/harness";
import {
  ASKER,
  BOT,
  directMessage,
  postedTo,
  serveLedger,
  TEAM,
  useAgent,
  waitFor,
} from "./support/slack-agent";

const MINUTES = Number(process.env.LOAD_MINUTES ?? 11);
const THINK_MS = Number(process.env.LOAD_THINK_MS ?? 15_000);
const SOURCE = "src_load_agent";
const WORK = "wrk_3m86gqr4iprv69040wrdx7rlik";
const HUGE = 2169;
const REPLY = "Load check: the importer work item is big, here's the gist.";
const CALL_TOOL = "eve__tool";

const agentDatabase = await createAgentDatabase();

const toolResults: number[] = [];
const toolsOffered = new Map<string, number>();
let answered = 0;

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

const answer = (stream: boolean, block: Record<string, unknown>) => {
  const stop = block.type === "tool_use" ? "tool_use" : "end_turn";
  const message = {
    id: `msg_${Date.now()}`,
    type: "message",
    role: "assistant",
    model: "claude-fake",
    stop_reason: stop,
    usage: { input_tokens: 1, output_tokens: 1 },
  };
  if (!stream) {
    return Response.json({ ...message, content: [block] });
  }
  const { input, text, ...start } = block;
  return sse([
    { type: "message_start", message: { ...message, content: [] } },
    {
      type: "content_block_start",
      index: 0,
      content_block:
        block.type === "tool_use"
          ? { ...start, input: {} }
          : { ...start, text: "" },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta:
        block.type === "tool_use"
          ? { type: "input_json_delta", partial_json: JSON.stringify(input) }
          : { type: "text_delta", text },
    },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: stop },
      usage: { output_tokens: 1 },
    },
    { type: "message_stop" },
  ]);
};

interface ModelRequest {
  readonly messages: readonly { readonly content: unknown }[];
  readonly stream?: boolean;
  readonly tools?: readonly { readonly name: string }[];
}

const textOf = (content: unknown): string =>
  Array.isArray(content)
    ? content.map((part) => textOf(part.text ?? part.content ?? "")).join("")
    : String(content);

const model = Bun.serve({
  port: 0,
  idleTimeout: 255,
  fetch: async (request) => {
    const body = (await request.json()) as ModelRequest;
    const stream = body.stream === true;
    const names = (body.tools ?? []).map(({ name }) => name);
    const key = names.includes(CALL_TOOL) ? "with eve__tool" : names.join(",");
    toolsOffered.set(key, (toolsOffered.get(key) ?? 0) + 1);
    const last = body.messages.at(-1)?.content;
    const result = Array.isArray(last)
      ? last.find((part: { type?: string }) => part.type === "tool_result")
      : undefined;
    if (result !== undefined) {
      toolResults.push(
        Math.ceil(new TextEncoder().encode(textOf(result.content)).length / 4)
      );
    }
    if (result === undefined && names.includes(CALL_TOOL)) {
      return answer(stream, {
        type: "tool_use",
        id: `toolu_${Date.now()}`,
        name: CALL_TOOL,
        input: {
          name: "ledger__entities_get",
          input: { ref: { kind: "work", id: WORK }, format: "detailed" },
        },
      });
    }
    await Bun.sleep(THINK_MS);
    answered++;
    return answer(stream, { type: "text", text: `${REPLY} #${answered}` });
  },
});

useAgent(`${import.meta.dir}/../.output/server/index.mjs`);
Object.assign(process.env, {
  ANTHROPIC_API_KEY: "sk-load-fake",
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${model.port}/v1`,
  AGENT_DATABASE_URL: agentDatabase,
});

const pct = (values: readonly number[], p: number) =>
  Math.round(
    values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * p)] ?? 0
  );

const ticksOf = (pid: string) => {
  try {
    const fields = readFileSync(`/proc/${pid}/stat`, "utf8")
      .split(") ")[1]
      ?.split(" ");
    return Number(fields?.[11]) + Number(fields?.[12]);
  } catch {
    return 0;
  }
};

const postgresCpu = Effect.promise(() =>
  new Response(
    Bun.spawn([
      "docker",
      "stats",
      "--no-stream",
      "--format",
      "{{.CPUPerc}}",
      "avazal-postgres",
    ]).stdout
  ).text()
).pipe(Effect.map((text) => text.trim()));

const seedHugeWork = (orgId: string) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() =>
      seqWrite(db, orgId, async (tx) => {
        const { rows } = await tx.execute(
          sql`select nextval('ledger.seq')::int as seq`
        );
        const seq = Number(rows[0]?.seq);
        await tx.execute(
          sql`create temp table huge on commit drop as
            select subject from (
              select distinct e.subject from ledger.events e
              where e.org_id = ${orgId}
                and not exists (select 1 from ledger.work_members m where m.org_id = e.org_id and m.subject = e.subject)
              union all
              select 'note:huge-' || n from generate_series(1, ${HUGE}) n
            ) s limit ${HUGE}`
        );
        await tx.execute(
          sql`insert into ledger.work_items (org_id, id, state, anchor, opened_at, last_at, seq)
            select ${orgId}, ${WORK}, 'closed', min(subject), now(), now(), ${seq} from huge`
        );
        await tx.execute(
          sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq)
            select ${orgId}, subject, ${WORK}, 'part_of', ${seq} from huge`
        );
        return { seq, result: undefined };
      })
    )
  );

const installSlack = (orgId: string, userId: string) =>
  Effect.gen(function* () {
    const admin = yield* Admin;
    yield* Effect.promise(async () => {
      await admin.execute(
        sql`insert into ledger.sources (org_id, id, name, kind, created_by, granted_at, created_at, enabled) values (${orgId}, ${SOURCE}, 'Acme', 'slack', ${userId}, now(), now(), true)`
      );
      await admin.execute(
        sql`insert into ledger.slack_installs (org_id, source_id, workspace_key, api_app_id, team_id, is_enterprise_install, installed_by, installed_at) values (${orgId}, ${SOURCE}, ${TEAM}, 'ALIVE', ${TEAM}, false, ${userId}, now())`
      );
      await admin.execute(
        sql`insert into ledger.slack_connections (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, connected_at)
          select ${orgId}, ${SOURCE}, case when n = 0 then ${ASKER} else 'UMEMBER' || n end, ${userId},
            case when n = 0 then ${personOf(userId)} else 'per_bench_' || n end, decode('01', 'hex'), '{}', false, now()
          from generate_series(0, 29) n`
      );
    });
    yield* Effect.flatMap(SlackConnections, (connections) =>
      connections.connect(
        orgId,
        SOURCE,
        {
          bot: true,
          personId: "per_bot",
          scopes: ["chat:write"],
          slackUserId: BOT,
          userId,
        },
        Redacted.make("xoxb-load")
      )
    ).pipe(Effect.provide(SlackConnectionsLive));
  });

const dataset = (orgId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      const { rows } = await admin.execute(
        sql`select
          (select count(*) from ledger.asks where org_id = ${orgId})::int as asks_org,
          (select count(*) from ledger.asks)::int as asks_all,
          (select count(*) from ledger.events)::int as events_all,
          (select count(distinct org_id) from ledger.events)::int as orgs,
          (select count(*) from ledger.slack_connections where org_id = ${orgId} and not bot)::int as members,
          (select count(*) from ledger.work_members where work_id = ${WORK})::int as huge_members`
      );
      return rows[0];
    })
  );

it.live(Harness, (MINUTES + 30) * 60_000)(
  "10x load with the agent bundle",
  (it) => {
    it.effect(
      "keeps /healthz fast while a reply and a trigger turn stay in flight",
      () =>
        Effect.gen(function* () {
          const seedStart = Date.now();
          const { session } = yield* seedBenchOrg({
            events: 8000,
            people: 30,
            asks: 2900,
          });
          yield* seedBenchOrg({ events: 2000, people: 10, asks: 300 });
          yield* seedHugeWork(session.orgId);
          yield* installSlack(session.orgId, session.userId);
          console.log(
            "LOAD seeded",
            JSON.stringify({
              ...(yield* dataset(session.orgId)),
              seedSeconds: (Date.now() - seedStart) / 1000,
            })
          );

          const ledger = yield* serveLedger;
          const eve = Option.getOrThrow(yield* Eve);
          const watched = Effect.tryPromise(() =>
            eve
              .fetch(new Request(`http://agent${AGENT_ALIVE_ROUTE}`))
              .then((response) => response.json() as Promise<Watched[]>)
          );
          yield* watched.pipe(
            Effect.retry(
              Schedule.spaced("250 millis").pipe(Schedule.upTo("60 seconds"))
            )
          );
          const api = Bun.serve({
            port: 0,
            fetch: (request) => ledger(request),
          });
          yield* Effect.addFinalizer(() => Effect.promise(() => api.stop()));

          const started = Date.now();
          const running = () => Date.now() - started < MINUTES * 60_000;
          const replies: number[] = [];
          const turns: number[] = [];
          const failures: string[] = [];
          const open = { reply: 0, trigger: 0 };
          const fewest = {
            reply: Number.POSITIVE_INFINITY,
            trigger: Number.POSITIVE_INFINITY,
          };
          let missed = 0;

          const dms = (asker: string) =>
            Effect.gen(function* () {
              while (running()) {
                const channel = `D${asker}`;
                const before = postedTo(channel);
                const askedAt = Date.now();
                open.reply++;
                yield* directMessage(
                  ledger,
                  asker,
                  `what's the state of the importer? ${replies.length}`
                );
                const reply = yield* waitFor(() => {
                  const text = postedTo(channel);
                  return text !== before && text?.startsWith("Load check")
                    ? text
                    : undefined;
                }, 200);
                open.reply--;
                if (reply === undefined) {
                  missed++;
                } else {
                  replies.push(Date.now() - askedAt);
                }
              }
            });
          const triggers = (id: string) =>
            Effect.gen(function* () {
              while (running()) {
                const firedAt = Date.now();
                open.trigger++;
                const result = yield* Effect.either(
                  eve.turn(id, "LOAD trigger: summarize the importer")
                );
                open.trigger--;
                if (Either.isRight(result)) {
                  turns.push(Date.now() - firedAt);
                } else {
                  failures.push(String(result.left.reason).slice(0, 200));
                }
              }
            });
          const staggered = <A, E, R>(loop: Effect.Effect<A, E, R>) =>
            Effect.zipRight(Effect.sleep(`${THINK_MS / 2} millis`), loop);
          const loops = yield* Effect.fork(
            Effect.all(
              [
                dms(ASKER),
                triggers("fire_load_a"),
                staggered(dms(SECOND_ASKER)),
                staggered(triggers("fire_load_b")),
              ],
              { concurrency: "unbounded", discard: true }
            )
          );

          const latencies: number[] = [];
          const lag: number[] = [];
          const pids = new Set<string>();
          const minutes: object[] = [];
          let expected = performance.now() + 100;
          const lagTimer = setInterval(() => {
            const now = performance.now();
            lag.push(Math.max(0, now - expected));
            expected = now + 100;
          }, 100);

          let minuteStart = Date.now();
          let minuteCpu = process.cpuUsage();
          let childTicks = new Map(
            agentPids().map((pid) => [pid, ticksOf(pid)])
          );
          let minuteFrom = 0;
          let minuteFewest = { ...fewest };
          const steady = () =>
            Date.now() - started > THINK_MS * 2 &&
            Date.now() - started < MINUTES * 60_000 - THINK_MS * 2;
          while (running()) {
            if (steady()) {
              fewest.reply = Math.min(fewest.reply, open.reply);
              fewest.trigger = Math.min(fewest.trigger, open.trigger);
              minuteFewest = {
                reply: Math.min(minuteFewest.reply, open.reply),
                trigger: Math.min(minuteFewest.trigger, open.trigger),
              };
            }
            const at = performance.now();
            const response = yield* Effect.promise(() =>
              fetch(`http://127.0.0.1:${api.port}/healthz`)
            );
            latencies.push(performance.now() - at);
            if (response.status !== 200) {
              failures.push(`healthz ${response.status}`);
            }
            for (const pid of agentPids()) {
              pids.add(pid);
            }
            if (Date.now() - minuteStart >= 60_000) {
              const elapsed = Date.now() - minuteStart;
              const used = process.cpuUsage(minuteCpu);
              const children = agentPids();
              const child = children.reduce(
                (sum, pid) => sum + ticksOf(pid) - (childTicks.get(pid) ?? 0),
                0
              );
              const window = latencies.slice(minuteFrom);
              minutes.push({
                minute: minutes.length + 1,
                apiCpuPercent: Math.round(
                  ((used.user + used.system) / 1000 / elapsed) * 100
                ),
                agentCpuPercent: Math.round(((child * 10) / elapsed) * 100),
                postgresCpu: yield* postgresCpu,
                healthzP50: pct(window, 0.5),
                healthzP99: pct(window, 0.99),
                healthzMax: Math.round(Math.max(...window)),
                lagP99: pct(lag.slice(-600), 0.99),
                lagMax: Math.round(Math.max(...lag.slice(-600))),
                replies: replies.length,
                triggerTurns: turns.length,
                fewestOpen: minuteFewest,
                agentPids: children,
                rssMb: Math.round(process.memoryUsage().rss / 1_048_576),
              });
              console.log("LOAD minute", JSON.stringify(minutes.at(-1)));
              minuteStart = Date.now();
              minuteCpu = process.cpuUsage();
              childTicks = new Map(children.map((pid) => [pid, ticksOf(pid)]));
              minuteFrom = latencies.length;
              minuteFewest = {
                reply: Number.POSITIVE_INFINITY,
                trigger: Number.POSITIVE_INFINITY,
              };
            }
            yield* Effect.sleep("250 millis");
          }
          clearInterval(lagTimer);
          yield* Fiber.join(loops);

          const summary = {
            minutes: (Date.now() - started) / 60_000,
            healthz: {
              samples: latencies.length,
              p50: pct(latencies, 0.5),
              p99: pct(latencies, 0.99),
              max: Math.round(Math.max(...latencies)),
            },
            lagP50: pct(lag, 0.5),
            lagP99: pct(lag, 0.99),
            lagMax: Math.round(Math.max(...lag)),
            replies: replies.length,
            replyMsP50: pct(replies, 0.5),
            replyMsMax: Math.max(0, ...replies),
            missedReplies: missed,
            triggerTurns: turns.length,
            triggerMsP50: pct(turns, 0.5),
            failures,
            inFlightPercent: {
              reply: Math.round((busy.dm / (Date.now() - started)) * 100),
              trigger: Math.round(
                (busy.trigger / (Date.now() - started)) * 100
              ),
            },
            agentProcesses: [...pids],
            respawns: pids.size - 1,
            toolResults: toolResults.length,
            toolResultMaxTokens: Math.max(0, ...toolResults),
            toolsOffered: Object.fromEntries(toolsOffered),
          };
          console.log("LOAD summary", JSON.stringify(summary));

          expect(replies.length).toBeGreaterThan(0);
          expect(turns.length).toBeGreaterThan(0);
          expect(summary.respawns).toBe(0);
          expect(summary.healthz.max).toBeLessThan(200);
          expect(summary.toolResultMaxTokens).toBeLessThanOrEqual(
            TOKEN_BUDGET + 200
          );
        }).pipe(Effect.scoped)
    );
  }
);

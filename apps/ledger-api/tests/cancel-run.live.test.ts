import { expect } from "bun:test";
import { AGENT_ALIVE_ROUTE } from "@avazal/ledger/agent/agent-host";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Schedule } from "effect";
import { Eve } from "../src/agent/eve";
import type { Watched } from "../src/agent/eve-watch";
import {
  agentPids,
  createAgentDatabase,
  queryAgent,
} from "./support/agent-database";
import { Harness } from "./support/harness";
import {
  ASKER,
  directMessage,
  installSlack,
  serveLedger,
  slackCalls,
  useAgent,
} from "./support/slack-agent";

const agentDatabase = await createAgentDatabase();

const modelAsked: number[] = [];
const model = Bun.serve({
  port: 0,
  idleTimeout: 255,
  fetch: () => {
    modelAsked.push(Date.now());
    return new Promise<Response>(() => undefined);
  },
});

useAgent(`${import.meta.dir}/../.output/server/index.mjs`);
Object.assign(process.env, {
  ANTHROPIC_API_KEY: "sk-cancel-fake",
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${model.port}/v1`,
  AGENT_DATABASE_URL: agentDatabase,
  AGENT_TURN_DEADLINE: "10 minutes",
});

const JOBS_OF_RUN = `select j.id, j.attempts, j.max_attempts, j.locked_by, j.run_at, left(j.last_error, 200) as last_error
  from graphile_worker._private_jobs j
  where convert_from(decode(j.payload->>'data', 'base64'), 'utf8') like '%"' || $1 || '"%'`;

const runEvents = (runId: string) =>
  queryAgent<{ type: string }>(
    agentDatabase,
    "select type from workflow.workflow_events where run_id = $1 order by id",
    [runId]
  );

const posts = (from: number) =>
  slackCalls.slice(from).filter(({ method }) => method.startsWith("chat."));

it.live(Harness, 300_000)("scripts/cancel-run.ts", (it) => {
  it.effect(
    "cancels an in-flight agent run through its event log without replaying it or posting",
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

        const askedAt = slackCalls.length;
        yield* directMessage(ledger, ASKER, "what needs me?");
        const open = yield* watched.pipe(
          Effect.filterOrFail((turns) => turns.length > 0),
          Effect.retry(poll)
        );
        const runId = open[0]?.runId ?? "";
        yield* Effect.promise(() => Bun.sleep(3000));
        const inFlight = {
          status: yield* queryAgent(
            agentDatabase,
            "select status, job_prefix from workflow.workflow_runs where id = $1",
            [runId]
          ),
          jobs: yield* queryAgent(agentDatabase, JOBS_OF_RUN, [runId]),
          modelCalls: modelAsked.length,
          posts: posts(askedAt).length,
        };

        const script = Bun.spawnSync(
          [
            process.execPath,
            `${import.meta.dir}/../scripts/cancel-run.ts`,
            runId,
            "cancel-run.ts live test",
          ],
          {
            cwd: `${import.meta.dir}/..`,
            env: { ...process.env, LEDGER_AGENT_DATABASE_URL: agentDatabase },
          }
        );
        const output = script.stdout.toString() + script.stderr.toString();
        const modelCallsAtCancel = modelAsked.length;
        const eventsAtCancel = (yield* runEvents(runId)).map(
          ({ type }) => type
        );

        const [before] = agentPids();
        process.kill(Number(before), "SIGKILL");
        yield* watched.pipe(
          Effect.filterOrFail(() => agentPids()[0] !== before),
          Effect.retry(
            Schedule.spaced("500 millis").pipe(Schedule.upTo("60 seconds"))
          )
        );
        const unlockDeadWorkers = queryAgent(
          agentDatabase,
          `update graphile_worker._private_jobs set locked_at = null, locked_by = null
           where locked_at < now() - interval '5 seconds'
             and id in (select id from (${JOBS_OF_RUN}) j)`,
          [runId]
        );
        const settled = yield* unlockDeadWorkers.pipe(
          Effect.zipRight(queryAgent(agentDatabase, JOBS_OF_RUN, [runId])),
          Effect.filterOrFail((jobs) => jobs.length === 0),
          Effect.retry(
            Schedule.spaced("1 second").pipe(Schedule.upTo("60 seconds"))
          ),
          Effect.orElse(() => queryAgent(agentDatabase, JOBS_OF_RUN, [runId]))
        );
        yield* Effect.promise(() => Bun.sleep(10_000));
        const events = yield* runEvents(runId);
        const after = {
          status: yield* queryAgent<{ status: string }>(
            agentDatabase,
            "select status from workflow.workflow_runs where id = $1",
            [runId]
          ),
          events: events.map(({ type }) => type),
          jobs: settled,
          modelCalls: modelAsked.length,
          posts: posts(askedAt).length,
          respawnedAgent: agentPids(),
          killedAgent: before,
        };
        console.log(
          JSON.stringify({ runId, inFlight, eventsAtCancel, after }, null, 1)
        );
        console.log(output);

        expect(script.exitCode).toBe(0);
        expect(eventsAtCancel.at(-1)).toBe("run_cancelled");
        expect(after.status[0]?.status).toBe("cancelled");
        expect(
          after.events
            .slice(eventsAtCancel.length)
            .filter((type) => type !== "run_cancelled")
        ).toEqual([]);
        expect(after.modelCalls).toBe(modelCallsAtCancel);
        expect(after.jobs).toEqual([]);
        expect(after.posts).toBe(inFlight.posts);
      }).pipe(Effect.scoped)
  );
});

import { expect } from "bun:test";
import { AGENT_ALIVE_ROUTE } from "@avazal/ledger/agent/agent-host";
import { it } from "@avazal/testing/effect-test";
import { adminDatabaseUrl } from "@avazal/testing/test-database-config";
import { Effect, Either, Fiber, Option, Schedule } from "effect";
import pg from "pg";
import { Eve } from "../src/agent/eve";
import type { Watched } from "../src/agent/eve-watch";
import { Harness } from "./support/harness";
import {
  ASKER,
  directMessage,
  installSlack,
  serveLedger,
  slackCalls,
  useAgent,
} from "./support/slack-agent";

const agentDatabase = Effect.runSync(adminDatabaseUrl).replace(
  /\/[^/]*$/,
  "/agent_load"
);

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
  ANTHROPIC_API_KEY: "sk-deadline-fake",
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${model.port}/v1`,
  AGENT_DATABASE_URL: agentDatabase,
  AGENT_TURN_DEADLINE: "8 seconds",
});

const runStatus = (runId: string) =>
  Effect.promise(async () => {
    const client = new pg.Client({ connectionString: agentDatabase });
    await client.connect();
    const { rows } = await client.query(
      "select status from workflow.workflow_runs where id = $1",
      [runId]
    );
    await client.end();
    return rows[0]?.status as string | undefined;
  });

const posts = (from: number) =>
  slackCalls
    .slice(from)
    .filter(({ method }) => method.startsWith("chat."))
    .map(({ method, body }) => ({
      method,
      text: body.markdown_text ?? body.text,
    }));

it.live(Harness, 240_000)("a turn past its deadline", (it) => {
  it.effect(
    "is cancelled in the agent process, posts nothing late, and fails a trigger turn",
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
        const openedAt = Date.now();
        yield* watched.pipe(
          Effect.filterOrFail((turns) => turns.length === 0),
          Effect.retry(poll)
        );
        const settledAfterMs = Date.now() - openedAt;
        const postsAtSettle = posts(askedAt);
        yield* Effect.sleep("10 seconds");
        const status = yield* runStatus(runId);
        console.log({
          runId,
          status,
          settledAfterMs,
          modelCalls: modelAsked.length,
          postsAtSettle,
          postsAfter: posts(askedAt),
        });

        expect(runId).toStartWith("wrun_");
        expect(status).toBe("cancelled");
        expect(posts(askedAt)).toEqual(postsAtSettle);

        yield* watched.pipe(Effect.retry(poll));
        const startedAt = Date.now();
        const turn = yield* Effect.fork(
          Effect.either(eve.turn("fire_deadline", "write the trigger message"))
        );
        const fired = yield* watched.pipe(
          Effect.filterOrFail((turns) => turns.length > 0),
          Effect.retry(poll)
        );
        const triggerRun = fired[0]?.runId ?? "";
        const result = yield* Fiber.join(turn);
        const failedAfterMs = Date.now() - startedAt;
        const triggerStatus = yield* runStatus(triggerRun).pipe(
          Effect.filterOrFail((found) => found === "cancelled"),
          Effect.retry(poll),
          Effect.orElseSucceed(() => "not cancelled")
        );
        console.log({
          triggerRun,
          triggerStatus,
          failedAfterMs,
          failed: result._tag,
        });

        expect(Either.isLeft(result)).toBe(true);
        expect(triggerStatus).toBe("cancelled");
      }).pipe(Effect.scoped)
  );
});

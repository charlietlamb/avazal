import { afterAll } from "bun:test";
import { Jev, jevCostUsd } from "@avazal/jev/jev";
import { makeJev } from "@avazal/jev/jev-live";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer, Option } from "effect";
import { AskJudge } from "../../src/asks/ask-judge";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import { AskJudgeLive } from "../../src/asks/store/ask-judge-live";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { LedgerJevConfig } from "../../src/links/judge/link-judge-live";
import { AskId } from "../../src/schema/ids";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { deriveAsks } from "../../tests/asks/ask-support";
import { slackPost, timestamp } from "../../tests/asks/slack-reply-support";
import { inbox, inboxServices, join } from "../../tests/inbox/inbox-support";
import { rows, withStore } from "../../tests/support/test-store";
import { CASES, type Case, USERS } from "./cases";

interface Call {
  readonly answers: unknown;
  readonly ms: number;
  readonly questions: readonly string[];
  readonly usd: number;
}

const calls: Call[] = [];

const CountedJev = Layer.effect(
  Jev,
  Effect.gen(function* () {
    const config = yield* LedgerJevConfig;
    if (Option.isNone(config)) {
      return yield* Effect.dieMessage("set TYPESAFE_API_KEY");
    }
    const jev = yield* makeJev(config.value);
    return Jev.of({
      ask: (questions, input) =>
        Effect.gen(function* () {
          const start = yield* Clock.currentTimeMillis;
          const decision = yield* jev.ask(questions, input);
          calls.push({
            answers: decision.answers,
            ms: (yield* Clock.currentTimeMillis) - start,
            questions: Object.keys(questions),
            usd: jevCostUsd(decision.usage),
          });
          return decision;
        }),
    });
  })
).pipe(Layer.provide(FetchHttpClient.layer));

const layer = withStore(
  Layer.mergeAll(
    inboxServices,
    AskDeriverLive,
    AskJudgeLive.pipe(
      Layer.provide(Layer.mergeAll(CountedJev, JevMeterLive, IntakeLimitsLive))
    )
  )
);

const judgeAll = (org: string) =>
  Effect.flatMap(AskJudge, (judge) =>
    Effect.zipRight(deriveAsks(org), judge.runOnce).pipe(
      Effect.repeat({ while: (claimed) => claimed > 0 })
    )
  ).pipe(Effect.orDie);

const ASK_QUESTIONS = new Set(["asksAction", "requestsWork", "blocking"]);
const resolving = (call: Call) =>
  !call.questions.some((question) => ASK_QUESTIONS.has(question));

const results: Record<string, unknown>[] = [];

const run = (found: Case) =>
  Effect.gen(function* () {
    const org = `org_bench_${found.id.replaceAll("-", "_")}`;
    yield* Effect.forEach(USERS, (user) => join(org, `slack:user:T1:${user}`), {
      discard: true,
    });
    const now = yield* Clock.currentTimeMillis;
    const keys = new Map<string, string>();
    const posted = new Map<string, string>();
    for (const message of found.messages) {
      const ts = timestamp(now, -Math.round(message.minutesAgo * 60));
      const thread = message.thread && posted.get(message.thread);
      const { id } = yield* slackPost(org, {
        user: message.user,
        text: message.text,
        ts,
        ...(thread ? { thread_ts: thread } : {}),
      });
      if (message.key) {
        keys.set(id, message.key);
        posted.set(message.key, ts);
      }
      yield* judgeAll(org);
    }
    const asks = yield* rows<{
      id: string;
      addressee: string;
      first_event_id: string;
    }>(
      sql`select id, addressee, first_event_id from ledger.asks
        where org_id = ${org} and until_seq is null`
    );
    const open = new Set<string>();
    const stages: Record<string, string> = {};
    for (const ask of asks) {
      const stage = yield* inbox(org, ask.addressee, (store) =>
        store.get(AskId.make(ask.id))
      ).pipe(
        Effect.map(({ item }) => item.stage),
        Effect.catchTag("AskNotFound", () => Effect.succeed("hidden")),
        Effect.orDie
      );
      stages[keys.get(ask.first_event_id) ?? ask.id] = stage;
      if (stage === "needsYou") {
        open.add(keys.get(ask.first_event_id) ?? ask.id);
      }
    }
    const got = [...open].sort().join(",");
    const want = [...found.open].sort().join(",");
    const missing = found.messages.flatMap(({ key }) =>
      key === undefined || key in stages ? [] : [key]
    );
    const judged = calls.filter(resolving);
    results.push({
      id: found.id,
      kind: found.kind,
      ok: got === want && missing.length === 0,
      missing,
      open: got,
      want,
      calls: judged.length,
      ms: judged.reduce((sum, call) => sum + call.ms, 0),
      usd: judged.reduce((sum, call) => sum + call.usd, 0),
      answers: judged.map((call) => call.answers),
      stages,
    });
    calls.length = 0;
  });

it.live(layer)("Slack answer matching", (test) => {
  for (const found of CASES) {
    test.effect(found.id, () => run(found), { timeout: 300_000 });
  }
});

afterAll(() => {
  console.log(`RESULTS ${JSON.stringify(results)}`);
});

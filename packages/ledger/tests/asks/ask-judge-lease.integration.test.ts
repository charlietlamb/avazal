import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { AskJudge } from "../../src/asks/ask-judge";
import { execute } from "../support/test-store";
import { asksOf, deriveAsks } from "./ask-support";
import {
  answerWith,
  DAN,
  jev,
  jobsOf,
  judgeAll,
  judgeLayer,
  labelsOf,
  MAYA,
  say,
} from "./judge-support";

const ASKS = { asksAction: 0.92, requestsWork: 0.2 };

const mention = (org: string) =>
  say(org, MAYA, "can you check the export?", "2026-12-06T11:00:00Z", {
    mentions: ["UDAN"],
  });

it.live(judgeLayer)("ask judge leases", (test) => {
  test.effect("a worker killed mid-job is resumed and writes once", () =>
    Effect.gen(function* () {
      const org = "org_judge_resume";
      answerWith(ASKS);
      yield* mention(org);
      yield* deriveAsks(org);
      yield* execute(
        sql`update ledger.ask_jobs set state = 'leased', lease_token = 'dead-worker', lease_until = now() - interval '1 second', attempts = 1 where org_id = ${org}`
      );
      yield* judgeAll(org);
      yield* judgeAll(org);
      expect(jev.calls()).toHaveLength(1);
      expect((yield* asksOf(org)).map((row) => row.addressee)).toEqual([DAN]);
      expect((yield* labelsOf(org)).map(({ question }) => question)).toEqual([
        "aboutCode",
        "asksAction",
        "blocking",
        "important",
        "requestsWork",
      ]);
      expect(yield* jobsOf(org)).toEqual([{ state: "done", reason: null }]);
    })
  );

  test.effect("a live lease held by another worker is not taken", () =>
    Effect.gen(function* () {
      const org = "org_judge_held";
      answerWith(ASKS);
      yield* mention(org);
      yield* deriveAsks(org);
      yield* execute(
        sql`update ledger.ask_jobs set state = 'leased', lease_token = 'other', lease_until = now() + interval '1 hour', attempts = 1 where org_id = ${org}`
      );
      yield* Effect.flatMap(AskJudge, (judge) => judge.runOnce);
      expect(yield* asksOf(org)).toEqual([]);
      expect(jev.calls()).toEqual([]);
    })
  );

  test.effect(
    "a dead-lettered judge job is retried instead of surfacing the mention unjudged",
    () =>
      Effect.gen(function* () {
        const org = "org_judge_dead_letter";
        answerWith(ASKS);
        yield* mention(org);
        yield* deriveAsks(org);
        yield* execute(
          sql`update ledger.ask_jobs set state = 'failed', reason = 'attempts', attempts = 3 where org_id = ${org}`
        );
        yield* deriveAsks(org);
        expect(yield* asksOf(org)).toEqual([]);
        expect(yield* jobsOf(org)).toEqual([
          { state: "pending", reason: null },
        ]);
        yield* judgeAll(org);
        expect(jev.calls()).toHaveLength(1);
        expect((yield* asksOf(org)).map((row) => row.addressee)).toEqual([DAN]);
      })
  );

  test.effect("a deleted message makes no ask", () =>
    Effect.gen(function* () {
      const org = "org_judge_deleted";
      answerWith(ASKS);
      yield* mention(org);
      yield* deriveAsks(org);
      yield* execute(
        sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values (${org}, 'source', 'src_asks', 1, 'src_asks', now())`
      );
      yield* judgeAll(org);
      expect(jev.calls()).toEqual([]);
      expect(yield* asksOf(org)).toEqual([]);
      expect(yield* jobsOf(org)).toEqual([{ state: "done", reason: null }]);
    })
  );
});

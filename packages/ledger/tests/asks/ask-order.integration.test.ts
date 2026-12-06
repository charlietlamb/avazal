import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { AskJudge } from "../../src/asks/ask-judge";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import { group, join } from "../inbox/inbox-support";
import { execute, rows, withStore } from "../support/test-store";
import { deriveAsks, eventIdOf } from "./ask-support";
import {
  answerBy,
  DAN,
  INES,
  jev,
  judgeAll,
  judgeStores,
  MAYA,
  say,
} from "./judge-support";

const layer = withStore(Layer.mergeAll(judgeStores, InboxStoreLive));

const THREAD = "slack:C3/1.000";

const messageOf = (state: unknown) =>
  typeof state === "object" && state !== null && "message" in state
    ? String(state.message)
    : "";

const answering = () =>
  answerBy(({ state }) => ({
    asksAction: messageOf(state).includes("can you") ? 0.92 : 0.1,
    requestsWork: 0.2,
    answers: 0.93,
    withdraws: 0.9,
  }));

const openIds = (org: string) =>
  Effect.map(
    rows<{ id: string }>(
      sql`select id from ledger.asks where org_id = ${org} and until_seq is null order by id`
    ),
    (found) => found.map(({ id }) => id)
  );

const thread = (org: string, actor: string, closing: string) =>
  Effect.gen(function* () {
    yield* join(org, DAN);
    yield* say(org, DAN, "the export is out", "2026-12-06T09:00:00Z", {
      subject: THREAD,
    });
    yield* say(org, MAYA, "can you send me the logs?", "2026-12-06T09:05:00Z", {
      reply: THREAD,
    });
    yield* say(org, actor, closing, "2026-12-06T09:10:00Z", { reply: THREAD });
    return (yield* eventIdOf(
      org,
      "slack:C1/2026-12-06T09:10:00Z",
      "slack.message.posted"
    ))[0];
  });

const strayFirst = (org: string, event: string | undefined) =>
  Effect.gen(function* () {
    yield* execute(
      sql`insert into ledger.ask_jobs (org_id, event_id, questions, due_at)
        values (${org}, ${event ?? ""}, array['asksAction', 'requestsWork'], now() - interval '1 hour')`
    );
    yield* Effect.flatMap(AskJudge, (judge) => judge.runOnce).pipe(
      Effect.orDie
    );
  });

const closes = [
  ["answers", INES, "they're in the export bucket"],
  ["withdraws", MAYA, "never mind, sorted"],
] as const;

it.live(layer)("judged resolves in thread order", (test) => {
  for (const [question, actor, closing] of closes) {
    for (const stray of [false, true]) {
      test.effect(
        `${question} resolves the ask${stray ? " when the reply's job is claimed first" : ""}`,
        () =>
          Effect.gen(function* () {
            const org = `org_order_${question}_${stray}`;
            answering();
            const event = yield* thread(org, actor, closing);
            expect(event).toBeDefined();
            if (stray) {
              yield* strayFirst(org, event);
              expect(Object.keys(jev.calls()[0]?.questions ?? {})).toEqual([
                "asksAction",
                "requestsWork",
              ]);
            }
            yield* judgeAll(org);
            expect(yield* group(org, DAN, "needsYou")).toEqual([]);
            const [done] = yield* group(org, DAN, "done");
            expect(done?.ask).toBeDefined();
            expect(
              (yield* rows<{ question: string }>(
                sql`select question from ledger.ask_labels where org_id = ${org} and subject_ask_id = ${done?.ask ?? ""}`
              )).map((row) => row.question)
            ).toEqual([question]);
          })
      );
    }
  }

  test.effect(
    "a rebuild after deleting asks and cursors keeps every id without Jev",
    () =>
      Effect.gen(function* () {
        const org = "org_order_rebuild";
        answering();
        yield* thread(org, INES, "they're in the export bucket");
        yield* say(
          org,
          MAYA,
          "can you check this @dan?",
          "2026-12-06T09:20:00Z",
          {
            mentions: ["UDAN"],
            subject: "slack:C3/2.000",
          }
        );
        yield* judgeAll(org);
        const ids = yield* openIds(org);
        const calls = jev.calls().length;
        expect(ids).toHaveLength(2);
        yield* execute(sql`delete from ledger.asks where org_id = ${org}`);
        yield* execute(
          sql`delete from ledger.ask_cursors where org_id = ${org}`
        );
        yield* deriveAsks(org);
        expect(yield* openIds(org)).toEqual(ids);
        expect(jev.calls()).toHaveLength(calls);
        expect(
          (yield* group(org, DAN, "done")).map((item) => item.ask)
        ).toHaveLength(1);
      })
  );
});

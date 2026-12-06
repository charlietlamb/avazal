import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import { execute, rows } from "../support/test-store";
import { asksOf, deriveAsks, post } from "./ask-support";
import {
  answerBy,
  answerWith,
  DAN,
  INES,
  jev,
  jobsOf,
  judgeAll,
  judgeLayer,
  labelsOf,
  MAYA,
  ROOT,
  say,
} from "./judge-support";

const JudgeOff = AskDeriverLive.pipe(
  Layer.provide(Layer.setConfigProvider(ConfigProvider.fromMap(new Map())))
);

const deriveJudgeOff = (org: string) =>
  Effect.provide(deriveAsks(org), JudgeOff);

const asksRows = (org: string) =>
  rows<{ addressee: string; id: string; last_event_id: string }>(
    sql`select addressee, id, last_event_id from ledger.asks where org_id = ${org} and until_seq is null order by addressee = ${MAYA}, addressee`
  );

const epochOf = (org: string) =>
  rows<{ epoch: string }>(
    sql`select epoch::text as epoch from ledger.ask_cursors where org_id = ${org}`
  );

const messageOf = (state: unknown) =>
  typeof state === "object" && state !== null && "message" in state
    ? String(state.message)
    : "";

it.live(judgeLayer)("ask replay when the judge turns on", (test) => {
  test.effect(
    "a history derived with the judge off gains its judged asks and resolves exactly once",
    () =>
      Effect.gen(function* () {
        const org = "org_replay_judge";
        yield* say(
          org,
          MAYA,
          "can you check the Acme retries?",
          "2026-12-06T09:00:00Z",
          {
            mentions: ["UDAN"],
          }
        );
        yield* say(
          org,
          INES,
          "retries are fixed in 4.2",
          "2026-12-06T09:05:00Z",
          {
            reply: ROOT,
          }
        );
        yield* say(
          org,
          DAN,
          "can you send me the logs?",
          "2026-12-06T09:10:00Z",
          {
            reply: ROOT,
          }
        );
        yield* post(org, {
          type: "github.pull_request.review_requested",
          subject: "github:acme/app/pull/1192",
          actor: "github:user:dan",
          at: "2026-12-06T09:15:00Z",
          data: { requestedReviewer: "github:user:charlie" },
        });
        yield* deriveJudgeOff(org);
        const before = yield* asksRows(org);
        expect(before.map((row) => row.addressee)).toEqual([
          "github:user:charlie",
          DAN,
        ]);
        expect(yield* jobsOf(org)).toEqual([]);

        answerBy(({ state }) => ({
          asksAction: messageOf(state).includes("can you") ? 0.92 : 0.1,
          requestsWork: 0.2,
          answers: 0.93,
        }));
        yield* judgeAll(org);
        expect(yield* epochOf(org)).toEqual([{ epoch: "2" }]);
        const after = yield* asksRows(org);
        expect(after.slice(0, 2)).toEqual(before);
        expect(after.map((row) => row.addressee)).toEqual([
          "github:user:charlie",
          DAN,
          MAYA,
        ]);
        expect(jev.calls()).toHaveLength(3);

        yield* execute(
          sql`update ledger.ask_cursors set epoch = 1 where org_id = ${org}`
        );
        yield* judgeAll(org);
        expect(yield* asksRows(org)).toEqual(after);
        expect(jev.calls()).toHaveLength(3);
        expect(yield* epochOf(org)).toEqual([{ epoch: "2" }]);
        expect(
          (yield* labelsOf(org)).filter((label) => label.question === "answers")
        ).toEqual([
          expect.objectContaining({
            p: 0.93,
            subject_ask_id: expect.any(String),
          }),
        ]);
        expect(yield* jobsOf(org)).toEqual([
          { state: "done", reason: null },
          { state: "done", reason: null },
          { state: "done", reason: null },
        ]);
      })
  );

  test.effect("a message older than the Inbox window is not judged", () =>
    Effect.gen(function* () {
      const org = "org_replay_window";
      answerWith({ asksAction: 0.92, requestsWork: 0.2 });
      yield* say(
        org,
        MAYA,
        "can you check the export?",
        "2026-10-27T10:00:00Z",
        {
          mentions: ["UDAN"],
        }
      );
      yield* judgeAll(org);
      expect(jev.calls()).toEqual([]);
      expect(yield* jobsOf(org)).toEqual([]);
      expect(yield* asksOf(org)).toEqual([]);
    })
  );
});

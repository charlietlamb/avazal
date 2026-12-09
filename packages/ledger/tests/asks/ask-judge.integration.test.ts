import { expect } from "bun:test";
import { askAnswers } from "@avazal/asks/ask-answers-fake";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { askLabels } from "../../src/inbox/store/ask-labels-repository";
import { wholeOrg } from "../../src/store/visible";
import { execute } from "../support/test-store";
import { asksOf } from "./ask-support";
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

const ASKED = "can you check the Acme webhook retries?";
const NOTHING = { asksAction: 0.1, requestsWork: 0.1 };
const ASKS = { asksAction: 0.92, requestsWork: 0.2 };

const mention = (org: string) =>
  say(org, MAYA, ASKED, "2026-12-06T10:00:00Z", { mentions: ["UDAN"] });

const openAsk = (org: string) =>
  Effect.gen(function* () {
    answerWith(ASKS);
    yield* mention(org);
    yield* judgeAll(org);
    const [ask] = yield* asksOf(org);
    return ask?.id;
  });

it.live(judgeLayer)("ask judge", (test) => {
  test.effect("a blocking FYI makes no ask and keeps no blocking rating", () =>
    Effect.gen(function* () {
      const org = "org_judge_nothing";
      answerWith({ ...NOTHING, blocking: 0.96 });
      yield* say(
        org,
        MAYA,
        "FYI, I'm blocked on the export.",
        "2026-12-06T10:00:00Z",
        {
          mentions: ["UDAN"],
        }
      );
      yield* judgeAll(org);
      expect(yield* asksOf(org)).toEqual([]);
      expect(jev.calls()).toHaveLength(1);
      expect(Object.keys(jev.calls()[0]?.questions ?? {}).sort()).toEqual([
        "aboutCode",
        "asksAction",
        "blocking",
        "important",
        "requestsWork",
      ]);
      expect(yield* labelsOf(org)).toEqual([
        expect.objectContaining({ question: "aboutCode" }),
        expect.objectContaining({ question: "asksAction", p: 0.1 }),
        expect.objectContaining({ question: "important", p: 0.9 }),
        expect.objectContaining({ question: "requestsWork", p: 0.1 }),
      ]);
      expect(yield* jobsOf(org)).toEqual([{ state: "done", reason: null }]);
    })
  );

  for (const [kind, message, score] of [
    ["blocked", "I'm blocked until I have the export. Can you send it?", 0.93],
    ["routine", "Can you send the export?", 0.05],
    ["urgent", "Can you send the export by noon? It's urgent.", 0.05],
  ] as const) {
    test.effect(`rates a ${kind} ask in the same judge call`, () =>
      Effect.gen(function* () {
        const org = `org_judge_blocking_${kind}`;
        answerBy(askAnswers);
        yield* say(org, MAYA, message, "2026-12-06T10:00:00Z", {
          mentions: ["UDAN"],
        });
        yield* judgeAll(org);
        expect(jev.calls()).toHaveLength(1);
        const asks = yield* asksOf(org);
        expect(asks.map(({ addressee }) => addressee)).toEqual([DAN]);
        expect(yield* labelsOf(org)).toContainEqual(
          expect.objectContaining({
            question: "blocking",
            p: score,
            subject_ask_id: null,
          })
        );
        const event = asks[0]?.last_event_id ?? "";
        const labels = yield* askLabels(
          yield* LedgerDatabase,
          { ...wholeOrg(org), asOfSeq: Number.MAX_SAFE_INTEGER },
          [],
          [event]
        );
        expect(labels.rating(event).blocking).toBeCloseTo(score);
        expect(labels.rating("missing-event").blocking).toBeUndefined();
      })
    );
  }

  test.effect("a mention judged an ask asks its addressee", () =>
    Effect.gen(function* () {
      const org = "org_judge_asks";
      yield* openAsk(org);
      expect(
        (yield* asksOf(org)).map((row) => [row.addressee, row.open])
      ).toEqual([[DAN, true]]);
      expect(
        (yield* labelsOf(org)).every(
          (label) =>
            label.policy_version === "inbox-asks-1" && label.model !== ""
        )
      ).toBe(true);
    })
  );

  test.effect("a teammate's answer is judged answers about the open ask", () =>
    Effect.gen(function* () {
      const org = "org_judge_teammate";
      const askId = yield* openAsk(org);
      answerWith({ ...NOTHING, answers: 0.93 });
      yield* say(
        org,
        INES,
        "retries are fixed in 4.2",
        "2026-12-06T10:05:00Z",
        {
          reply: ROOT,
        }
      );
      yield* judgeAll(org);
      expect(jev.calls()).toHaveLength(1);
      expect(jev.calls()[0]?.state).toEqual({
        ask: ASKED,
        message: "retries are fixed in 4.2",
      });
      expect(yield* labelsOf(org)).toContainEqual(
        expect.objectContaining({
          question: "answers",
          p: 0.93,
          subject_ask_id: askId,
        })
      );
      expect((yield* asksOf(org)).map((row) => row.addressee)).toEqual([DAN]);
    })
  );

  test.effect("the asker's never mind is judged withdraws", () =>
    Effect.gen(function* () {
      const org = "org_judge_withdraws";
      const askId = yield* openAsk(org);
      answerWith({ withdraws: 0.9 });
      yield* say(org, MAYA, "never mind, sorted", "2026-12-06T10:06:00Z", {
        reply: ROOT,
      });
      yield* judgeAll(org);
      expect(Object.keys(jev.calls()[0]?.questions ?? {})).toEqual([
        "withdraws",
      ]);
      expect(yield* labelsOf(org)).toContainEqual(
        expect.objectContaining({
          question: "withdraws",
          p: 0.9,
          subject_ask_id: askId,
        })
      );
    })
  );

  test.effect(
    "over the safeguard a mention still asks and a thread reply does not",
    () =>
      Effect.gen(function* () {
        const org = "org_judge_safeguard";
        answerWith(ASKS);
        yield* execute(
          sql`insert into ledger.usage (org_id, day, meter, safeguard_usd) values (${org}, (now() at time zone 'utc')::date, 'asks', 0)`
        );
        yield* mention(org);
        yield* say(org, DAN, "can you send the logs?", "2026-12-06T10:07:00Z", {
          reply: ROOT,
        });
        yield* judgeAll(org);
        expect(jev.calls()).toEqual([]);
        expect((yield* asksOf(org)).map((row) => row.addressee)).toEqual([DAN]);
        expect(yield* labelsOf(org)).toEqual([]);
        expect(yield* jobsOf(org)).toEqual([
          { state: "skipped", reason: "safeguard" },
          { state: "skipped", reason: "safeguard" },
        ]);
      })
  );
});

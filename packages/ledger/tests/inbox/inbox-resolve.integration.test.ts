import { expect, test } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { factsOf, judgedKey } from "../../src/inbox/facts-of";
import { stageOf } from "../../src/inbox/stage";
import { Cause } from "../../src/schema/inbox";
import { SLACK_CHANNEL_REPLY } from "../../src/store/visible";
import { assertLinks } from "../support/test-links";
import { createdIds } from "../support/test-store";
import { link, message, pr, write } from "../work/work-support";
import { event, NOW, asked as replyAsk } from "./inbox-facts";
import {
  ask,
  askId,
  CHARLIE,
  DAN,
  group,
  inbox,
  inboxLayer,
  join,
  label,
  MAYA,
  post,
} from "./inbox-support";

const CHARLIE_ELSEWHERE = "slack:user:T2:UCHARLIE";

const asked = (org: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    const event = yield* post(org, message(1));
    yield* ask(org, { id: askId(1), root: message(1), event });
  });

const needsYou = (org: string) =>
  Effect.map(group(org, CHARLIE, "needsYou"), (items) =>
    items.map((item) => item.ask)
  );

const detail = (org: string) =>
  inbox(org, CHARLIE, (store) => store.get(askId(1))).pipe(Effect.orDie);

test("a judged channel reply carries provenance and Undo restores the ask", () => {
  const { ask } = replyAsk();
  const reply = { ...event(15), actor: ask.addressee.actor };
  const thread = {
    addressee: new Set<string>(),
    events: [{ event: reply, data: {}, judgedReply: true as const }],
    finishes: [],
    judged: new Set<string>(),
    memberships: [],
    reopens: [],
  };
  const facts = factsOf(ask, thread);
  expect(stageOf(facts, undefined, NOW)).toEqual({
    stage: "done",
    cause: { _tag: "resolved", by: "answered", judged: true, event: reply },
  });
  expect(stageOf(facts, { keptSeq: reply.seq }, NOW).stage).toBe("needsYou");
});

test("Undo restores Tell after a judged customer update but preserves newer judgments", () => {
  const { ask } = replyAsk();
  const promise = { ...event(12), actor: ask.addressee.actor };
  const delivery = { ...event(25), actor: ask.addressee.actor };
  const newer = { ...event(26), actor: ask.addressee.actor };
  const withdrawal = { ...event(27), actor: ask.asker.actor };
  const earlyWithdrawal = { ...event(11), actor: ask.asker.actor };
  const interveningWithdrawal = { ...event(22), actor: ask.asker.actor };
  const deployment = event(20, "github.deployment.success");
  const thread = {
    addressee: new Set<string>(),
    finishes: [
      {
        confirmedProduction: true,
        event: deployment,
        news: "live",
      },
    ],
    memberships: [],
    reopens: [],
  } as const;
  const verdict = (
    events: readonly (typeof delivery)[],
    mark?: { readonly keptSeq: number }
  ) =>
    stageOf(
      factsOf(ask, {
        ...thread,
        events: events.map((event) => ({ event, data: {} })),
        judged: new Set([
          judgedKey(promise.id, "promisesCustomerUpdate"),
          judgedKey(delivery.id, "deliversCustomerUpdate"),
          judgedKey(newer.id, "deliversCustomerUpdate"),
          judgedKey(withdrawal.id, "withdraws"),
          judgedKey(earlyWithdrawal.id, "withdraws"),
          judgedKey(interveningWithdrawal.id, "withdraws"),
        ]),
      }),
      mark,
      NOW
    );
  const cleared = verdict([promise, delivery, newer]);
  expect(cleared).toEqual({
    stage: "done",
    cause: {
      _tag: "resolved",
      by: "answered",
      judged: true,
      event: delivery,
    },
  });
  if (cleared.cause?._tag !== "resolved") {
    throw new Error("Expected a resolved cause");
  }
  expect(Schema.encodeSync(Cause)(cleared.cause)).toMatchObject({
    judged: true,
    event: { actor: ask.addressee.actor },
  });
  const mark = { keptSeq: delivery.seq };
  const finished: Cause = { _tag: "finished", news: "live", event: deployment };
  expect(verdict([promise, delivery], mark)).toEqual({
    stage: "needsYou",
    shownAs: "tell",
    cause: finished,
  });
  expect(verdict([promise, delivery, newer], mark)).toEqual({
    stage: "done",
    cause: { _tag: "resolved", by: "answered", judged: true, event: newer },
  });
  expect(verdict([promise, delivery, withdrawal], mark)).toEqual({
    stage: "done",
    cause: { _tag: "resolved", by: "withdrawn", event: withdrawal },
  });
  expect(verdict([promise, delivery, newer, withdrawal], mark)).toEqual({
    stage: "done",
    cause: { _tag: "resolved", by: "answered", judged: true, event: newer },
  });
  expect(
    verdict([promise, delivery, withdrawal], { keptSeq: withdrawal.seq })
  ).toEqual({ stage: "needsYou", shownAs: "tell", cause: finished });
  expect(verdict([promise, withdrawal], { keptSeq: withdrawal.seq })).toEqual({
    stage: "needsYou",
    shownAs: "tell",
    cause: finished,
  });
  const afterWithdrawal = [earlyWithdrawal, promise, delivery];
  expect(verdict(afterWithdrawal)).toMatchObject({
    stage: "done",
    cause: { by: "withdrawn", event: earlyWithdrawal },
  });
  expect(verdict(afterWithdrawal, { keptSeq: earlyWithdrawal.seq })).toEqual(
    cleared
  );
  expect(verdict(afterWithdrawal, mark)).toEqual({
    stage: "needsYou",
    shownAs: "tell",
    cause: finished,
  });
  for (const events of [
    [earlyWithdrawal, promise, interveningWithdrawal],
    [earlyWithdrawal, promise, interveningWithdrawal, delivery],
  ]) {
    expect(verdict(events, { keptSeq: earlyWithdrawal.seq })).toEqual({
      stage: "done",
      cause: {
        _tag: "resolved",
        by: "withdrawn",
        event: interveningWithdrawal,
      },
    });
  }
  expect(verdict([])).toEqual({ stage: "done", cause: finished });
});

it.live(inboxLayer)("inbox resolve cues", (test) => {
  test.effect("the addressee's reply resolves it as Done", () =>
    Effect.gen(function* () {
      const org = "org_resolve_answered";
      yield* asked(org);
      const direct = yield* post(org, message(1), CHARLIE);
      yield* post(org, message(2), CHARLIE);
      expect(yield* needsYou(org)).toEqual([]);
      const [done] = yield* group(org, CHARLIE, "done");
      expect(done?.ask).toBe(askId(1));
      const cause = done?.cause;
      expect(cause).toMatchObject({
        _tag: "resolved",
        by: "answered",
        event: { id: direct },
      });
      if (cause?._tag !== "resolved") {
        throw new Error("Expected a resolved cause");
      }
      expect(cause).not.toHaveProperty("judged");
      const rejected = yield* Effect.flip(
        inbox(org, CHARLIE, (store) =>
          store.mark({ ask: askId(1), mark: "kept", keptSeq: cause.event.seq })
        )
      );
      expect(rejected._tag).toBe("AskNotFound");
    })
  );

  test.effect("Undo restores an ask cleared by a judged channel reply", () =>
    Effect.gen(function* () {
      const org = "org_resolve_channel_undo";
      yield* join(org, CHARLIE);
      const question = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event: question });
      const reply = yield* post(org, message(2), CHARLIE);
      expect(yield* needsYou(org)).toEqual([askId(1)]);
      yield* assertLinks(org, [
        {
          from: reply,
          to: question,
          rel: "replies_to",
          tier: "auto",
          method: SLACK_CHANNEL_REPLY,
          evidence: [
            { eventId: reply, field: "title" },
            { eventId: question, field: "title" },
          ],
        },
      ]);
      const { item } = yield* detail(org);
      const cause = item.cause;
      expect(item.stage).toBe("done");
      expect(cause).toMatchObject({
        _tag: "resolved",
        by: "answered",
        judged: true,
        event: { id: reply, actor: CHARLIE },
      });
      if (cause?._tag !== "resolved") {
        throw new Error("Expected a resolved cause");
      }
      yield* inbox(org, CHARLIE, (store) =>
        store.mark({ ask: askId(1), mark: "kept", keptSeq: cause.event.seq })
      );
      expect(yield* needsYou(org)).toEqual([askId(1)]);
    })
  );

  test.effect(
    "a teammate's answer resolves it once judged, with that cause",
    () =>
      Effect.gen(function* () {
        const org = "org_resolve_teammate";
        yield* asked(org);
        const answer = yield* post(org, message(1), DAN);
        expect(yield* needsYou(org)).toEqual([askId(1)]);
        yield* label(org, answer, "answers", 0.9, askId(1));
        expect(yield* needsYou(org)).toEqual([]);
        const { item } = yield* detail(org);
        expect(item.stage).toBe("done");
        expect(item.cause).toMatchObject({ _tag: "resolved", by: "teammate" });
        expect(
          String(item.cause?._tag === "resolved" && item.cause.event.id)
        ).toBe(answer);
        expect(item.exit).toBeUndefined();
        if (item.cause?._tag !== "resolved") {
          throw new Error("Expected a resolved cause");
        }
        const keptSeq = item.cause.event.seq;
        yield* inbox(org, CHARLIE, (store) =>
          store.mark({ ask: askId(1), mark: "kept", keptSeq })
        );
        expect(yield* needsYou(org)).toEqual([askId(1)]);
        const later = yield* post(org, message(1), MAYA);
        yield* label(org, later, "withdraws", 0.9, askId(1));
        const [done] = yield* group(org, CHARLIE, "done");
        expect(done?.cause).toMatchObject({
          _tag: "resolved",
          by: "withdrawn",
        });
      })
  );

  test.effect("Undo preserves a direct reply followed by a withdrawal", () =>
    Effect.gen(function* () {
      const org = "org_resolve_keep_certain";
      yield* asked(org);
      const teammate = yield* post(org, message(1), DAN);
      yield* label(org, teammate, "answers", 0.9, askId(1));
      const { item } = yield* detail(org);
      if (item.cause?._tag !== "resolved") {
        throw new Error("Expected a resolved cause");
      }
      const keptSeq = item.cause.event.seq;
      yield* inbox(org, CHARLIE, (store) =>
        store.mark({ ask: askId(1), mark: "kept", keptSeq })
      );
      expect(yield* needsYou(org)).toEqual([askId(1)]);
      const direct = yield* post(org, message(1), CHARLIE);
      const withdrawal = yield* post(org, message(1), MAYA);
      yield* label(org, withdrawal, "withdraws", 0.9, askId(1));
      const [done] = yield* group(org, CHARLIE, "done");
      expect(done?.cause).toMatchObject({
        _tag: "resolved",
        by: "answered",
        event: { id: direct },
      });
    })
  );

  test.effect("the asker withdrawing resolves it as withdrawn", () =>
    Effect.gen(function* () {
      const org = "org_resolve_withdrawn";
      yield* asked(org);
      const never = yield* post(org, message(1), MAYA);
      yield* label(org, never, "withdraws", 0.9, askId(1));
      const [done] = yield* group(org, CHARLIE, "done");
      expect(done?.cause).toMatchObject({ _tag: "resolved", by: "withdrawn" });
    })
  );

  test.effect("a judged answer to another ask leaves this one open", () =>
    Effect.gen(function* () {
      const org = "org_resolve_other";
      yield* asked(org);
      const answer = yield* post(org, message(1), DAN);
      yield* label(org, answer, "answers", 0.9, askId(2));
      expect(yield* needsYou(org)).toEqual([askId(1)]);
    })
  );

  test.effect(
    "replies backfilled newest-first answer the ask before them",
    () =>
      Effect.gen(function* () {
        const org = "org_resolve_backfill";
        yield* join(org, CHARLIE);
        for (const minute of ["03", "02"]) {
          yield* write(org, message(1), "slack.message.posted", {}, undefined, {
            actor: CHARLIE,
            at: `2026-12-06T09:${minute}:00Z`,
          });
        }
        const [event = ""] = createdIds(
          yield* write(org, message(1), "slack.message.posted", {}, undefined, {
            actor: MAYA,
            at: "2026-12-06T09:01:00Z",
          })
        );
        yield* ask(org, { id: askId(1), root: message(1), event });
        expect(yield* needsYou(org)).toEqual([]);
      })
  );

  test.effect("the addressee answering from another account resolves it", () =>
    Effect.gen(function* () {
      const org = "org_resolve_other_account";
      yield* asked(org);
      yield* join(org, CHARLIE_ELSEWHERE);
      yield* post(org, message(1), CHARLIE_ELSEWHERE);
      expect(yield* needsYou(org)).toEqual([]);
    })
  );

  test.effect("a reply through a rejected link never answers", () =>
    Effect.gen(function* () {
      const org = "org_resolve_rejected_reply";
      yield* asked(org);
      const reply = yield* post(org, message(2), CHARLIE);
      yield* link(org, message(3), pr(3), "discusses", "rejected");
      yield* link(org, reply, message(1), "replies_to");
      expect(yield* needsYou(org)).toEqual([]);
      yield* link(org, reply, message(1), "replies_to", "rejected");
      expect(yield* needsYou(org)).toEqual([askId(1)]);
    })
  );

  test.effect("a review or a removed request resolves a decide", () =>
    Effect.gen(function* () {
      const org = "org_resolve_decide";
      yield* join(org, CHARLIE);
      for (const n of [1, 2]) {
        const written = yield* write(
          org,
          pr(n),
          "github.review_requested",
          {},
          undefined,
          { actor: DAN }
        );
        const [event = ""] = createdIds(written);
        yield* ask(org, {
          id: askId(n),
          root: pr(n),
          event,
          kind: "decide",
          reason: "review",
          asker: DAN,
        });
      }
      expect(
        (yield* group(org, CHARLIE, "needsYou")).map((i) => i.shownAs)
      ).toEqual(["decide", "decide"]);
      yield* write(org, pr(1), "github.review.approved", {}, undefined, {
        actor: CHARLIE,
      });
      yield* write(
        org,
        pr(2),
        "github.pull_request.review_request_removed",
        { requestedReviewer: CHARLIE },
        undefined,
        { actor: DAN }
      );
      expect(yield* needsYou(org)).toEqual([]);
      const done = yield* group(org, CHARLIE, "done");
      expect(done.map((item) => item.cause)).toContainEqual(
        expect.objectContaining({ _tag: "resolved", by: "withdrawn" })
      );
    })
  );
});

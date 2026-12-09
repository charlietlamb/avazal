import { describe, expect, test } from "bun:test";
import { Option, Schema } from "effect";
import { factsOf, judgedKey } from "../../src/inbox/facts-of";
import { itemOf } from "../../src/inbox/item-of";
import { stageOf } from "../../src/inbox/stage";
import { InboxItem } from "../../src/schema/inbox";
import { answer, asked, ENG_409, event, NOW } from "./inbox-facts";
import { OPEN_CASES } from "./stage-rows";
import { ANSWERED_CASES } from "./stage-rows-answered";

const STAGE_CASES = [...OPEN_CASES, ...ANSWERED_CASES];

describe("stageOf, first matching row wins", () => {
  test.each(STAGE_CASES)("%s", (_, facts, mark, verdict) => {
    expect(stageOf(facts, mark, NOW)).toEqual(verdict);
  });

  test.each(STAGE_CASES)("%s makes a valid item", (_, facts, mark) => {
    Option.map(itemOf(facts, mark, NOW), (item) =>
      expect(Schema.is(InboxItem)(item)).toBe(true)
    );
  });

  test("Undo keeps the observed answer open until another clearing event", () => {
    const facts = { ...asked(), answer: answer("teammate") };
    const kept = { keptSeq: 20 };
    expect(stageOf(facts, kept, NOW).stage).toBe("needsYou");
    expect(stageOf(facts, { ...kept, doneSeq: 20 }, NOW).stage).toBe("done");
    expect(stageOf(facts, { ...kept, snoozedUntil: NOW + 1 }, NOW).stage).toBe(
      "hidden"
    );
    const laterAnswer = answer("withdrawn", 21);
    expect(
      stageOf(
        { ...facts, afterKeep: () => ({ ...facts, answer: laterAnswer }) },
        kept,
        NOW
      )
    ).toEqual({
      stage: "done",
      cause: { _tag: "resolved", ...laterAnswer },
    });
  });

  test.each([
    "direct",
    "judged",
    "promise",
  ] as const)("a linked finish stays the clear after a later %s reply", (reply) => {
    const { ask } = asked();
    const finish = {
      event: event(20, "github.pull_request.merged"),
      news: "live",
    } as const;
    const posted = {
      ...event(21, "slack.message.posted", 23),
      actor: reply === "judged" ? ask.asker.actor : ask.addressee.actor,
    };
    const facts = factsOf(ask, {
      addressee: new Set(),
      chain: ENG_409,
      events: [{ event: posted, data: {} }],
      finishes: [finish],
      judged: new Set([
        judgedKey(
          posted.id,
          reply === "promise" ? "promisesCustomerUpdate" : "withdraws"
        ),
      ]),
      memberships: [{ chain: ENG_409, seq: 11 }],
      reopens: [],
    });
    const verdict = {
      stage: "done",
      cause: { _tag: "finished", ...finish },
    } as const;
    expect(stageOf(facts, undefined, NOW)).toEqual(verdict);
    expect(stageOf(facts, { keptSeq: posted.seq }, NOW)).toEqual(verdict);
  });

  test("a later finish only replaces a withdrawal after Undo", () => {
    const { ask } = asked();
    const withdrawal = { ...event(12), actor: ask.asker.actor };
    const reply = { ...event(24), actor: ask.addressee.actor };
    const finish = {
      event: event(20, "github.pull_request.merged"),
      news: "live",
    } as const;
    const facts = factsOf(ask, {
      addressee: new Set(),
      chain: ENG_409,
      events: [withdrawal, reply].map((event) => ({ event, data: {} })),
      finishes: [finish],
      judged: new Set([judgedKey(withdrawal.id, "withdraws")]),
      memberships: [{ chain: ENG_409, seq: 11 }],
      reopens: [],
    });
    expect(stageOf(facts, undefined, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "resolved", by: "withdrawn", event: withdrawal },
    });
    expect(stageOf(facts, { keptSeq: withdrawal.seq }, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "finished", ...finish },
    });
  });

  test("a later deploy does not change the clear caused by the merge", () => {
    const { ask } = asked();
    const merge = {
      event: event(20, "github.pull_request.merged"),
      news: "rollingOut",
    } as const;
    const facts = factsOf(ask, {
      addressee: new Set(),
      chain: ENG_409,
      events: [],
      finishes: [
        merge,
        { event: event(24, "github.deployment_status.success"), news: "live" },
      ],
      judged: new Set(),
      memberships: [{ chain: ENG_409, seq: 11 }],
      reopens: [],
    });
    expect(stageOf(facts, undefined, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "finished", ...merge },
    });
  });

  test.each([
    false,
    true,
  ])("a chain that reopens and ships drops the old closure (promise during closure: %s)", (promise) => {
    const { ask } = asked();
    const reply = { ...event(18), actor: ask.addressee.actor };
    const shipped = {
      event: event(24, "github.pull_request.merged"),
      news: "live",
    } as const;
    const facts = factsOf(ask, {
      addressee: new Set(),
      chain: ENG_409,
      events: [{ event: reply, data: {} }],
      finishes: [
        { event: event(15, "github.pull_request.closed"), news: "wontShip" },
        shipped,
      ],
      judged: new Set(
        promise ? [judgedKey(reply.id, "promisesCustomerUpdate")] : []
      ),
      memberships: [{ chain: ENG_409, seq: 11 }],
      reopens: [event(20, "github.pull_request.reopened")],
    });
    expect(stageOf(facts, undefined, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "finished", ...shipped },
    });
  });

  test.each([
    false,
    true,
  ])("Undo ignores a late-ingested older reply (fresh reply: %s)", (fresh) => {
    const { ask } = asked();
    const withdrawal = { ...event(20), actor: ask.asker.actor };
    const older = {
      ...event(24, "slack.message.posted", 15),
      actor: "slack:user:T1:UTEAMMATE" as typeof ask.addressee.actor,
    };
    const later = { ...event(25), actor: older.actor };
    const facts = factsOf(ask, {
      addressee: new Set(),
      events: [older, withdrawal, ...(fresh ? [later] : [])].map((event) => ({
        event,
        data: {},
      })),
      finishes: [],
      judged: new Set([
        judgedKey(withdrawal.id, "withdraws"),
        judgedKey(older.id, "answers"),
        judgedKey(later.id, "answers"),
      ]),
      memberships: [],
      reopens: [],
    });
    expect(stageOf(facts, { keptSeq: withdrawal.seq }, NOW)).toEqual(
      fresh
        ? {
            stage: "done",
            cause: { _tag: "resolved", by: "teammate", event: later },
          }
        : {
            stage: "needsYou",
            shownAs: "reply",
            cause: { _tag: "asked", event: ask.event },
          }
    );
  });

  test.each([
    "answered",
    "teammate",
  ] as const)("a later customer promise does not replace a clear by %s", (by) => {
    const { ask } = asked();
    const reply = {
      ...event(20),
      actor:
        by === "answered"
          ? ask.addressee.actor
          : ("slack:user:T1:UTEAMMATE" as typeof ask.addressee.actor),
    };
    const promise = { ...event(24), actor: ask.addressee.actor };
    const facts = factsOf(ask, {
      addressee: new Set(),
      events: [reply, promise].map((event) => ({ event, data: {} })),
      finishes: [],
      judged: new Set([
        judgedKey(reply.id, "answers"),
        judgedKey(promise.id, "promisesCustomerUpdate"),
      ]),
      memberships: [],
      reopens: [],
    });
    expect(stageOf(facts, undefined, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "resolved", by, event: reply },
    });
    if (by === "teammate") {
      expect(stageOf(facts, { keptSeq: reply.seq }, NOW)).toEqual({
        stage: "waiting",
        cause: { _tag: "resolved", by: "answered", event: promise },
      });
    }
  });

  test.each([
    11, 24,
  ])("Undo does not activate a previously suppressed customer promise at seq %s", (seq) => {
    const { ask } = asked();
    const withdrawal = { ...event(12), actor: ask.asker.actor };
    const promise = {
      ...event(seq, "slack.message.posted", 11),
      actor: ask.addressee.actor,
    };
    const facts = factsOf(ask, {
      addressee: new Set(),
      events: [
        { event: promise, data: {}, customerOnly: true },
        { event: withdrawal, data: {} },
      ],
      finishes: [],
      judged: new Set([
        judgedKey(withdrawal.id, "withdraws"),
        judgedKey(promise.id, "promisesCustomerUpdate"),
      ]),
      memberships: [],
      reopens: [],
    });
    expect(stageOf(facts, { keptSeq: withdrawal.seq }, NOW)).toEqual({
      stage: "needsYou",
      shownAs: "reply",
      cause: { _tag: "asked", event: ask.event },
    });
  });

  test.each([
    false,
    true,
  ])("a new customer promise after Undo waits for production (linked: %s)", (linked) => {
    const { ask } = asked();
    const withdrawal = { ...event(12), actor: ask.asker.actor };
    const promise = { ...event(24), actor: ask.addressee.actor };
    const facts = factsOf(ask, {
      addressee: new Set(),
      events: [withdrawal, promise].map((event) => ({ event, data: {} })),
      finishes: linked
        ? [
            {
              event: event(30, "github.pull_request.merged"),
              news: "rollingOut",
            },
          ]
        : [],
      judged: new Set([
        judgedKey(withdrawal.id, "withdraws"),
        judgedKey(promise.id, "promisesCustomerUpdate"),
      ]),
      memberships: linked ? [{ chain: ENG_409, seq: 11 }] : [],
      chain: linked ? ENG_409 : undefined,
      reopens: [],
    });
    expect(stageOf(facts, undefined, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "resolved", by: "withdrawn", event: withdrawal },
    });
    expect(stageOf(facts, { keptSeq: withdrawal.seq }, NOW)).toEqual({
      stage: "waiting",
      cause: { _tag: "resolved", by: "answered", event: promise },
    });
  });

  test("a reply while linked work was closed cannot clear a reopened ask", () => {
    const { ask } = asked();
    const closed = {
      event: event(15, "github.pull_request.closed"),
      news: "wontShip",
    } as const;
    const withdrawal = { ...event(18), actor: ask.asker.actor };
    const reopened = event(20, "github.pull_request.reopened");
    const teammate = {
      ...event(22),
      actor: "slack:user:T1:UTEAMMATE" as typeof ask.addressee.actor,
    };
    const merged = {
      event: event(24, "github.pull_request.merged"),
      news: "live",
    } as const;
    const entries = [withdrawal, teammate].map((event) => ({
      event,
      data: {},
    }));
    const thread = {
      addressee: new Set<string>(),
      chain: ENG_409,
      events: entries,
      finishes: [closed],
      judged: new Set([
        judgedKey(withdrawal.id, "withdraws"),
        judgedKey(teammate.id, "answers"),
      ]),
      memberships: [{ chain: ENG_409, seq: 11 }],
      reopens: [reopened],
    };
    expect(
      stageOf(
        factsOf(ask, { ...thread, events: entries.slice(0, 1) }),
        undefined,
        NOW
      ).stage
    ).toBe("needsYou");
    const facts = factsOf(ask, { ...thread, finishes: [closed, merged] });
    expect(stageOf(facts, undefined, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "resolved", by: "teammate", event: teammate },
    });
    expect(stageOf(facts, { keptSeq: teammate.seq }, NOW)).toEqual({
      stage: "done",
      cause: { _tag: "finished", ...merged },
    });
  });

  test("a bump after done brings the item back", () => {
    expect(stageOf(asked(), { doneSeq: 9 }, NOW).stage).toBe("needsYou");
  });

  test("an ended snooze shows the item again", () => {
    expect(stageOf(asked(), { snoozedUntil: NOW }, NOW).stage).toBe("needsYou");
  });
});

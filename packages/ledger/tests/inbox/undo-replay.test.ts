import { expect, test } from "bun:test";
import { factsOf, judgedKey } from "../../src/inbox/facts-of";
import { stageOf } from "../../src/inbox/stage";
import { asked, event, NOW } from "./inbox-facts";

test("Undo preserves a later judged answer that was ingested before the withdrawal", () => {
  const { ask } = asked();
  const withdrawal = { ...event(20), actor: ask.asker.actor };
  const later = {
    ...event(15, "slack.message.posted", 25),
    actor: "slack:user:T1:UTEAMMATE" as typeof ask.addressee.actor,
  };
  const thread = {
    addressee: new Set<string>(),
    events: [withdrawal, later].map((event) => ({ event, data: {} })),
    finishes: [],
    judged: new Set([judgedKey(withdrawal.id, "withdraws")]),
    memberships: [],
    reopens: [],
  };
  const mark = { keptSeq: withdrawal.seq, keptAt: withdrawal.occurredAt };

  expect(stageOf(factsOf(ask, thread), undefined, NOW)).toEqual({
    stage: "done",
    cause: { _tag: "resolved", by: "withdrawn", event: withdrawal },
  });
  expect(stageOf(factsOf(ask, thread), mark, NOW).stage).toBe("needsYou");
  thread.judged.add(judgedKey(later.id, "answers"));
  expect(stageOf(factsOf(ask, thread), mark, NOW)).toEqual({
    stage: "done",
    cause: { _tag: "resolved", by: "teammate", event: later },
  });
});

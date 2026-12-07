import { expect, test } from "bun:test";
import { DateTime } from "effect";
import { factsOf } from "../../src/inbox/facts-of";
import { asked, at, event } from "./inbox-facts";

const { ask } = asked();

const reply = (seq: number, minute: number) => ({
  event: {
    ...event(seq),
    actor: ask.addressee.actor,
    occurredAt: DateTime.unsafeMake(at(minute)),
  },
  data: {},
});

const thread = (events: ReturnType<typeof reply>[]) => ({
  events,
  finishes: [],
  judged: new Set<string>(),
  memberships: [],
  reopens: [],
});

test("a reply recorded before its question still answers it", () => {
  const answer = reply(4, 30);
  expect(factsOf(ask, thread([answer])).answer).toEqual({
    event: answer.event,
    by: "answered",
  });
});

test("a reply written before the question does not answer it", () => {
  expect(factsOf(ask, thread([reply(20, 5)])).answer).toBeUndefined();
});

import { describe, expect, test } from "bun:test";
import type { AskFacts, InboxMark } from "../../src/inbox/facts";
import { stageOf, type Verdict } from "../../src/inbox/stage";
import { answered, asked, ENG_409, event, parked } from "./inbox-facts";

const NOW = 1000;
const live = { event: event(30), news: "live" } as const;
const answer = (by: "answered" | "teammate" | "withdrawn", seq = 20) => ({
  event: event(seq),
  by,
});

type Row = readonly [string, AskFacts, InboxMark | undefined, Verdict];

const rows: readonly Row[] = [
  [
    "1 not an ask hides it",
    asked(),
    { dismissed: "not_ask" },
    { stage: "hidden" },
  ],
  [
    "1 not mine hides it",
    parked,
    { dismissed: "not_mine" },
    { stage: "hidden" },
  ],
  ["2 done at the latest ask", asked(), { doneSeq: 10 }, { stage: "done" }],
  [
    "3 a snooze past now hides it",
    asked(),
    { snoozedUntil: NOW + 1 },
    { stage: "hidden" },
  ],
  [
    "4 a review answers a decide",
    { ...asked("decide"), answer: answer("answered") },
    undefined,
    { stage: "done", cause: undefined },
  ],
  [
    "4 a removed review request withdraws a decide",
    { ...asked("decide"), answer: answer("withdrawn") },
    undefined,
    {
      stage: "done",
      cause: { _tag: "resolved", event: event(20), by: "withdrawn" },
    },
  ],
  [
    "5 an open review request needs a decision",
    asked("decide"),
    undefined,
    {
      stage: "needsYou",
      shownAs: "decide",
      cause: { _tag: "asked", event: event(10) },
    },
  ],
  [
    "6 a chain that finishes before a reply answers it",
    { ...asked(), chain: ENG_409, finish: live },
    undefined,
    {
      stage: "done",
      cause: { _tag: "finished", event: event(30), news: "live" },
    },
  ],
  [
    "7 an unanswered ask needs a reply",
    asked(),
    undefined,
    {
      stage: "needsYou",
      shownAs: "reply",
      cause: { _tag: "asked", event: event(10) },
    },
  ],
  [
    "8 an answered question is done",
    answered,
    undefined,
    { stage: "done", cause: undefined },
  ],
  [
    "8 a teammate's answer is done with that cause",
    { ...parked, answer: answer("teammate") },
    undefined,
    {
      stage: "done",
      cause: { _tag: "resolved", event: event(20), by: "teammate" },
    },
  ],
  [
    "8 the asker's withdrawal is done with that cause",
    { ...asked(), answer: answer("withdrawn") },
    undefined,
    {
      stage: "done",
      cause: { _tag: "resolved", event: event(20), by: "withdrawn" },
    },
  ],
  [
    "8 an answer to a request outside any chain is done",
    { ...answered, request: true },
    undefined,
    { stage: "done", cause: undefined },
  ],
  [
    "9 a rejected link leaves the request no longer linked",
    { ...parked, chain: undefined },
    undefined,
    {
      stage: "needsYou",
      shownAs: "reply",
      cause: { _tag: "unlinked", from: ENG_409 },
    },
  ],
  [
    "10 a reopen after telling brings it back",
    { ...parked, finish: live, told: event(40), reopened: event(50) },
    undefined,
    {
      stage: "needsYou",
      shownAs: "tell",
      cause: { _tag: "reopened", event: event(50) },
    },
  ],
  [
    "11 telling the asker after the finish is done",
    { ...parked, finish: live, told: event(40) },
    undefined,
    { stage: "done" },
  ],
  [
    "12 a finished chain needs telling",
    { ...parked, finish: live },
    undefined,
    {
      stage: "needsYou",
      shownAs: "tell",
      cause: { _tag: "finished", event: event(30), news: "live" },
    },
  ],
  [
    "13 a parked request waits on its chain",
    parked,
    undefined,
    {
      stage: "waiting",
      cause: { _tag: "resolved", event: event(20), by: "answered" },
    },
  ],
  [
    "13 an unlabelled answer in a chain parks",
    { ...parked, request: undefined },
    undefined,
    {
      stage: "waiting",
      cause: { _tag: "resolved", event: event(20), by: "answered" },
    },
  ],
];

describe("stageOf, first matching row wins", () => {
  test.each(rows)("%s", (_, facts, mark, verdict) => {
    expect(stageOf(facts, mark, NOW)).toEqual(verdict);
  });

  test("a bump after done brings the item back", () => {
    expect(stageOf(asked(), { doneSeq: 9 }, NOW).stage).toBe("needsYou");
  });

  test("an ended snooze shows the item again", () => {
    expect(stageOf(asked(), { snoozedUntil: NOW }, NOW).stage).toBe("needsYou");
  });

  test("a request labelled as not one does not park", () => {
    expect(stageOf({ ...parked, request: false }, undefined, NOW).stage).toBe(
      "done"
    );
  });

  test("a request answered before any chain parks once linked", () => {
    const linkedLater = { ...parked, chainAtAnswer: undefined };
    expect(stageOf(linkedLater, undefined, NOW).stage).toBe("waiting");
  });
});

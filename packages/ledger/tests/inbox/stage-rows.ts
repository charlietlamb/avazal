import type { AskFacts, InboxMark } from "../../src/inbox/facts";
import type { Verdict } from "../../src/inbox/stage";
import {
  answer,
  asked,
  ENG_409,
  event,
  finished,
  NOW,
  parked,
} from "./inbox-facts";

export type StageCase = readonly [
  string,
  AskFacts,
  InboxMark | undefined,
  Verdict,
];

export const resolvedBy = (by: "answered" | "teammate" | "withdrawn") => ({
  _tag: "resolved" as const,
  event: event(20),
  by,
});

export const OPEN_CASES: readonly StageCase[] = [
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
  [
    "1 a dismissal outranks done",
    asked(),
    { dismissed: "not_ask", doneSeq: 10 },
    { stage: "hidden" },
  ],
  ["2 done at the latest ask", asked(), { doneSeq: 10 }, { stage: "done" }],
  [
    "2 done outranks a snooze",
    asked(),
    { doneSeq: 10, snoozedUntil: NOW + 1 },
    { stage: "done" },
  ],
  [
    "2 done outranks a decide",
    asked("decide"),
    { doneSeq: 10 },
    { stage: "done" },
  ],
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
    { stage: "done", cause: resolvedBy("answered") },
  ],
  [
    "4 a removed review request withdraws a decide",
    { ...asked("decide"), answer: answer("withdrawn") },
    undefined,
    { stage: "done", cause: resolvedBy("withdrawn") },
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
    { ...asked(), chain: ENG_409, finish: finished("live") },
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
];

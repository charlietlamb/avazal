import {
  answer,
  answered,
  asked,
  ENG_409,
  event,
  finished,
  parked,
} from "./inbox-facts";
import { resolvedBy, type StageCase } from "./stage-rows";

const tell = (news: "live" | "rollingOut" | "wontShip"): StageCase => [
  `12 a finished chain needs telling, ${news}`,
  { ...parked, finish: finished(news) },
  undefined,
  {
    stage: "needsYou",
    shownAs: "tell",
    cause: { _tag: "finished", event: event(30), news },
  },
];

export const ANSWERED_CASES: readonly StageCase[] = [
  [
    "8 an answered question is done",
    answered,
    undefined,
    { stage: "done", cause: resolvedBy("answered") },
  ],
  [
    "8 a teammate's answer is done with that cause",
    { ...parked, answer: answer("teammate") },
    undefined,
    { stage: "done", cause: resolvedBy("teammate") },
  ],
  [
    "8 the asker's withdrawal is done with that cause",
    { ...asked(), answer: answer("withdrawn") },
    undefined,
    { stage: "done", cause: resolvedBy("withdrawn") },
  ],
  [
    "8 a request labelled as not one is done",
    { ...parked, request: false },
    undefined,
    { stage: "done", cause: resolvedBy("answered") },
  ],
  [
    "9 a rejected link leaves the request no longer linked",
    { ...parked, chain: undefined, finish: finished("live") },
    undefined,
    {
      stage: "needsYou",
      shownAs: "reply",
      cause: { _tag: "unlinked", from: ENG_409 },
    },
  ],
  [
    "10 a reopen after telling brings it back",
    {
      ...parked,
      finish: finished("live"),
      told: event(40),
      reopened: event(50),
    },
    undefined,
    {
      stage: "needsYou",
      shownAs: "tell",
      cause: { _tag: "reopened", event: event(50) },
    },
  ],
  [
    "11 telling the asker after the finish is done",
    { ...parked, finish: finished("live"), told: event(40) },
    undefined,
    {
      stage: "done",
      cause: { _tag: "resolved", by: "answered", event: event(40) },
    },
  ],
  tell("live"),
  tell("rollingOut"),
  tell("wontShip"),
  [
    "12 a reopen before telling still needs telling",
    { ...parked, finish: finished("live"), reopened: event(50) },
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
    { stage: "waiting", cause: resolvedBy("answered") },
  ],
  [
    "13 an unlabelled answer in a chain parks",
    { ...parked, request: undefined },
    undefined,
    { stage: "waiting", cause: resolvedBy("answered") },
  ],
  [
    "13 a request linked after its answer parks",
    { ...parked, chainAtAnswer: undefined },
    undefined,
    { stage: "waiting", cause: resolvedBy("answered") },
  ],
];

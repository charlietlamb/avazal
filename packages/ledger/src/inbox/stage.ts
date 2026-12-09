import { Array as Arr, Option } from "effect";
import type { AskChain, Cause, ShownAs, Stage } from "../schema/inbox";
import type { AskFacts, InboxMark } from "./facts";
import { parkedOn } from "./parked";

interface Judged extends AskFacts {
  readonly mark?: InboxMark;
  readonly now: number;
  readonly parked?: AskChain;
}

export interface Verdict {
  readonly cause?: Cause;
  readonly shownAs?: ShownAs;
  readonly stage: Stage | "hidden";
}

interface Row {
  readonly verdict: (facts: Judged) => Verdict;
  readonly when: (facts: Judged) => boolean;
}

const asked = (facts: Judged): Cause => ({
  _tag: "asked",
  event: facts.ask.event,
});

const resolved = ({ answer }: Judged): Cause | undefined =>
  answer === undefined
    ? undefined
    : { _tag: "resolved", event: answer.event, by: answer.by };

const finished = ({ finish }: Judged): Cause | undefined =>
  finish && {
    _tag: "finished",
    event: finish.event,
    news: finish.news,
    ...(finish.pr === undefined ? {} : { pr: finish.pr }),
  };

const hidden = (): Verdict => ({ stage: "hidden" });
const done = (): Verdict => ({ stage: "done" });

const needsReply = (facts: Judged): Verdict => ({
  stage: "needsYou",
  shownAs: "reply",
  cause: asked(facts),
});

const STAGE_ROWS: readonly Row[] = [
  {
    when: ({ mark }) => mark?.dismissed !== undefined,
    verdict: hidden,
  },
  {
    when: ({ mark, ask }) => (mark?.doneSeq ?? -1) >= ask.event.seq,
    verdict: done,
  },
  {
    when: ({ mark, now }) => (mark?.snoozedUntil ?? 0) > now,
    verdict: hidden,
  },
  {
    when: ({ ask, latestAnswer, parked, customerUpdate }) =>
      ask.kind === "reply" &&
      latestAnswer?.by === "answered" &&
      parked === undefined &&
      customerUpdate !== true,
    verdict: (facts) => ({
      stage: "done",
      cause: resolved({ ...facts, answer: facts.latestAnswer }),
    }),
  },
  {
    when: ({ mark, answer, ask, parked, customerUpdate }) =>
      answer !== undefined &&
      answer.by !== "answered" &&
      (mark?.keptSeq ?? -1) >= answer.event.seq &&
      customerUpdate !== true &&
      ask.kind === "reply" &&
      parked === undefined,
    verdict: (facts) => {
      const { latestAnswer, finish, mark } = facts;
      const kept = mark?.keptSeq ?? -1;
      if (finish && finish.event.seq > kept) {
        return { stage: "done", cause: finished(facts) };
      }
      if (latestAnswer && latestAnswer.event.seq > kept) {
        return {
          stage: "done",
          cause: resolved({ ...facts, answer: latestAnswer }),
        };
      }
      return needsReply(facts);
    },
  },
  {
    when: ({ customerUpdate }) => customerUpdate === true,
    verdict: (facts) => {
      if (facts.told !== undefined) {
        return done();
      }
      return facts.finish === undefined
        ? { stage: "waiting", cause: resolved(facts) }
        : { stage: "needsYou", shownAs: "tell", cause: finished(facts) };
    },
  },
  {
    when: ({ ask, answer }) => ask.kind === "decide" && answer !== undefined,
    verdict: (facts) => ({ stage: "done", cause: resolved(facts) }),
  },
  {
    when: ({ ask }) => ask.kind === "decide",
    verdict: (facts) => ({
      stage: "needsYou",
      shownAs: "decide",
      cause: asked(facts),
    }),
  },
  {
    when: ({ answer, finish }) => answer === undefined && finish !== undefined,
    verdict: (facts) => ({ stage: "done", cause: finished(facts) }),
  },
  {
    when: ({ answer }) => answer === undefined,
    verdict: needsReply,
  },
  {
    when: ({ parked }) => parked === undefined,
    verdict: (facts) => ({ stage: "done", cause: resolved(facts) }),
  },
  {
    when: ({ chain }) => chain === undefined,
    verdict: ({ parked }) => ({
      stage: "needsYou",
      shownAs: "reply",
      cause: parked && { _tag: "unlinked", from: parked },
    }),
  },
  {
    when: ({ told, reopened }) => told !== undefined && reopened !== undefined,
    verdict: ({ reopened }) => ({
      stage: "needsYou",
      shownAs: "tell",
      cause: reopened && { _tag: "reopened", event: reopened },
    }),
  },
  {
    when: ({ told }) => told !== undefined,
    verdict: done,
  },
  {
    when: ({ finish }) => finish !== undefined,
    verdict: (facts) => ({
      stage: "needsYou",
      shownAs: "tell",
      cause: finished(facts),
    }),
  },
  {
    when: () => true,
    verdict: (facts) => ({ stage: "waiting", cause: resolved(facts) }),
  },
];

export const stageOf = (
  facts: AskFacts,
  mark: InboxMark | undefined,
  now: number
): Verdict => {
  const judged: Judged = { ...facts, mark, now, parked: parkedOn(facts) };
  return Option.match(
    Arr.findFirst(STAGE_ROWS, (row) => row.when(judged)),
    { onNone: hidden, onSome: (row) => row.verdict(judged) }
  );
};

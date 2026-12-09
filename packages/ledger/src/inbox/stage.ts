import { Array as Arr, Option } from "effect";
import type { AskChain, Cause, ShownAs, Stage } from "../schema/inbox";
import type { AskFacts, InboxMark } from "./facts";
import { parkedOn } from "./parked";

interface Judged extends AskFacts {
  readonly keptAnswer: boolean;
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

const toldDone = ({ told, toldByTeammate }: Judged): Verdict => ({
  stage: "done",
  cause:
    told === undefined
      ? undefined
      : {
          _tag: "resolved",
          by: toldByTeammate ? "teammate" : "answered",
          event: told,
        },
});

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
    when: ({ customerUpdate }) => customerUpdate === true,
    verdict: (facts) => {
      if (facts.told !== undefined) {
        return toldDone(facts);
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
    when: ({ clearFinish }) => clearFinish !== undefined,
    verdict: (facts) => ({
      stage: "done",
      cause: finished({ ...facts, finish: facts.clearFinish }),
    }),
  },
  {
    when: ({ answer, finish }) => answer === undefined && finish !== undefined,
    verdict: (facts) => ({ stage: "done", cause: finished(facts) }),
  },
  {
    when: ({ keptAnswer, answer }) => keptAnswer && answer === undefined,
    verdict: needsReply,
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
    verdict: toldDone,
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

export const keptJudgments = (facts: AskFacts, mark: InboxMark | undefined) => {
  const kept = mark?.keptSeq;
  const replayed =
    kept === undefined ? undefined : facts.afterKeep?.(kept, mark?.keptAt);
  if (kept === undefined || (facts.afterKeep !== undefined && !replayed)) {
    return { keptAnswer: false, keptTell: false, replayed };
  }
  if (replayed !== undefined) {
    return {
      keptAnswer: facts.answer !== undefined && replayed.answer === undefined,
      keptTell: facts.told !== undefined && replayed.told === undefined,
      replayed,
    };
  }
  return {
    keptAnswer:
      facts.ask.kind === "reply" &&
      facts.customerUpdate !== true &&
      facts.answer !== undefined &&
      facts.answer.by !== "answered" &&
      facts.answer.event.seq <= kept,
    keptTell:
      facts.toldByTeammate === true &&
      facts.told !== undefined &&
      facts.told.seq <= kept,
    replayed,
  };
};

export const stageOf = (
  facts: AskFacts,
  mark: InboxMark | undefined,
  now: number
): Verdict => {
  const { keptAnswer, keptTell, replayed } = keptJudgments(facts, mark);
  const effective =
    replayed ??
    (keptAnswer || keptTell
      ? {
          ...facts,
          answer: keptAnswer ? undefined : facts.answer,
          told: keptTell ? undefined : facts.told,
        }
      : facts);
  const judged: Judged = {
    ...effective,
    keptAnswer,
    mark,
    now,
    parked: parkedOn(effective),
  };
  return Option.match(
    Arr.findFirst(STAGE_ROWS, (row) => row.when(judged)),
    { onNone: hidden, onSome: (row) => row.verdict(judged) }
  );
};

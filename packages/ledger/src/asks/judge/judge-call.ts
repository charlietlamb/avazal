import {
  ASKS_THRESHOLD,
  answers,
  asksAction,
  followingAsk,
  requestsWork,
  withdraws,
} from "@avazal/asks/ask-questions";
import { Option } from "effect";
import type { AskPlan, Verdict } from "../ask-plan";

const ASK_QUESTIONS = { asksAction, requestsWork };
const RESOLVE_QUESTIONS = { answers, withdraws };

export const ASK_POLICY = "inbox-asks-1";

export type Answers = Readonly<Record<string, number>>;

export interface Label {
  readonly p: number;
  readonly question: string;
  readonly subjectAskId: string | null;
}

export const judgeCall = (
  plan: AskPlan,
  message: string,
  askText: Option.Option<string>
) => ({
  questions: {
    ...(plan.asksJudged ? ASK_QUESTIONS : {}),
    ...Option.match(plan.resolve, {
      onNone: () => ({}),
      onSome: ({ question }) => ({ [question]: RESOLVE_QUESTIONS[question] }),
    }),
  },
  input: Option.match(askText, {
    onNone: () => ({ message }),
    onSome: (ask) => followingAsk(ask, message),
  }),
});

export const labelsOf = (plan: AskPlan, found: Answers): readonly Label[] =>
  Object.entries(found).map(([question, p]) => ({
    question,
    p,
    subjectAskId:
      question in RESOLVE_QUESTIONS
        ? Option.match(plan.resolve, {
            onNone: () => null,
            onSome: ({ ask }) => ask.id,
          })
        : null,
  }));

export const judgedVerdict =
  (found: Option.Option<Answers>): Verdict =>
  (cue) => {
    if (cue.judge._tag === "none") {
      return false;
    }
    return Option.match(found, {
      onNone: () => cue.judge._tag === "filter",
      onSome: (labels) => (labels.asksAction ?? 0) >= ASKS_THRESHOLD,
    });
  };

import {
  aboutCode,
  answers,
  asksAction,
  followingAsk,
  important,
  requestsWork,
  withdraws,
} from "@avazal/asks/ask-questions";
import { Option } from "effect";

const QUESTIONS = {
  asksAction,
  requestsWork,
  important,
  aboutCode,
  answers,
  withdraws,
};
const ABOUT_ASK = new Set(["answers", "withdraws"]);

type Question = keyof typeof QUESTIONS;

export const ASK_POLICY = "inbox-asks-1";

export type Answers = Readonly<Record<string, number>>;

const isQuestion = (name: string): name is Question => name in QUESTIONS;

export const judgeCall = (
  questions: readonly string[],
  message: string,
  askText: Option.Option<string>
) => ({
  questions: Object.fromEntries(
    questions.filter(isQuestion).map((name) => [name, QUESTIONS[name]])
  ),
  input: Option.match(askText, {
    onNone: () => ({ message }),
    onSome: (ask) => followingAsk(ask, message),
  }),
});

export const labelsOf = (found: Answers, subjectAskId: string | null) =>
  Object.entries(found).map(([question, p]) => ({
    question,
    p,
    subjectAskId: ABOUT_ASK.has(question) ? subjectAskId : null,
  }));

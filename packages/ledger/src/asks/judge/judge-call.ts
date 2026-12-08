import {
  aboutCode,
  answers,
  asksAction,
  deliversCustomerUpdate,
  followingAsk,
  important,
  promisesCustomerUpdate,
  requestsWork,
  withdraws,
} from "@avazal/asks/ask-questions";
import { Option } from "effect";
import { CUSTOMER_UPDATE_QUESTIONS } from "../ask-plan";

const QUESTIONS = {
  asksAction,
  requestsWork,
  important,
  aboutCode,
  answers,
  withdraws,
  promisesCustomerUpdate,
  deliversCustomerUpdate,
};
const ABOUT_ASK = new Set([
  "answers",
  "withdraws",
  ...CUSTOMER_UPDATE_QUESTIONS,
]);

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

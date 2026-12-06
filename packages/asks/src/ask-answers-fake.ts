import type { JevAnswers } from "@avazal/jev/jev-reply";
import { Option, Record, Schema } from "effect";

const YES = 0.93;
const NO = 0.05;

const AskState = Schema.Struct({
  ask: Schema.optional(Schema.String),
  message: Schema.String,
});

const decodeAskState = Schema.decodeUnknownOption(AskState);

const ASKS = /\?|\b(please|can you|could you|let me know)\b/i;
const WORK = /\b(fix|cap|send|ship|build|change|review|renew|update)\b/i;
const WITHDRAWS =
  /\b(never ?mind|sorted|figured it out|no longer need|ignore that)\b/i;
const HOLDS =
  /\?|\+1|\b(thanks|on it|looking|will check|in progress|curious)\b/i;

const RULES: Readonly<
  Record<string, (message: string, ask: string | undefined) => boolean>
> = {
  asksAction: (message) => ASKS.test(message),
  requestsWork: (message) => ASKS.test(message) && WORK.test(message),
  withdraws: (message, ask) => ask !== undefined && WITHDRAWS.test(message),
  answers: (message, ask) =>
    ask !== undefined && !(WITHDRAWS.test(message) || HOLDS.test(message)),
};

export const askAnswerOf = (key: string, state: unknown) => {
  const rule = RULES[key];
  return rule === undefined
    ? Option.none()
    : Option.map(decodeAskState(state), ({ message, ask }) =>
        rule(message, ask) ? YES : NO
      );
};

export const askAnswers: JevAnswers = ({ questions, state }) =>
  Record.filterMap(questions, (_, key) => askAnswerOf(key, state));

import { askAnswerOf, noteAnswerOf } from "@avazal/asks/ask-answers-fake";
import {
  type JevAnswers,
  type JevRequest,
  jevReply,
} from "@avazal/jev/jev-reply";
import { titleShare } from "@avazal/schema/refs/title-match";
import type { ItemMove } from "@avazal/schema/tasks/item-move";
import { Option, Record, Schema } from "effect";
import { linkAnswerOf } from "./stack-link-answers";

const ASKS = /\?/;
const TOPIC = /about this topic: \\"(.+?)\\"/;
const ITEM = /^item_\d+$/;
const SURE = 0.94;
const RELATED = 0.5;

const CUES: readonly (readonly [RegExp, ItemMove])[] = [
  [/\bnot\b|n't\b|\bstill\b|\byet\b/i, "none"],
  [/\bagain\b|\breopen/i, "reopen"],
  [/\bblock|\bstuck\b|\bwaiting\b|\bon hold\b/i, "blocked"],
  [/\bin progress\b|\bstarted\b|\bworking on\b|\bunder way\b/i, "doing"],
];

const StackState = Schema.Struct({
  message: Schema.Struct({ text: Schema.String }),
  todos: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        key: Schema.String,
        title: Schema.String,
        status: Schema.String,
      })
    ),
    { default: () => [] }
  ),
});

const decodeState = Schema.decodeUnknownOption(StackState);
const BREAKAGE = /bug|broken|error|crash/i;
const PROMPT_KEY = /^prompt_\d+$/;

const BUG_TYPE = {
  bug: 0.97,
  question: 0,
  request: 0,
  feature_request: 0,
  other: 0.03,
};

const probability = (
  key: string,
  question: unknown,
  text: string,
  asks: boolean
) => {
  const topic = TOPIC.exec(JSON.stringify(question))?.[1];
  if (topic !== undefined) {
    return text.toLowerCase().includes(topic.toLowerCase()) ? 0.95 : 0.04;
  }
  if (PROMPT_KEY.test(key)) {
    return BREAKAGE.test(text) ? 0.97 : 0.03;
  }
  if (key === "needs_reply") {
    return asks ? 0.92 : 0.08;
  }
  return key === "from_person" ? 0.95 : 0.04;
};

const itemAnswer = (
  todo: { readonly title: string; readonly status: string } | undefined,
  text: string
) => {
  if (todo === undefined || titleShare(todo.title, text) < RELATED) {
    return { unrelated: SURE, none: 1 - SURE };
  }
  const cued = CUES.find(([cue]) => cue.test(text))?.[1];
  const move = cued ?? (todo.status === "done" ? "none" : "done");
  return { [move]: SURE, unrelated: 1 - SURE };
};

const stackAnswers: JevAnswers = ({ questions, state }) => {
  const asks = ASKS.test(JSON.stringify(state));
  const read = decodeState(state);
  const text = Option.match(read, {
    onNone: () => "",
    onSome: ({ message }) => message.text,
  });
  const todos = Option.match(read, {
    onNone: () => [],
    onSome: ({ todos: found }) => found,
  });
  return Record.map(questions, (question, key) => {
    const judged = Option.orElse(
      Option.orElse(askAnswerOf(key, state), () => noteAnswerOf(key, state)),
      () => linkAnswerOf(key, state)
    );
    if (Option.isSome(judged)) {
      return judged.value;
    }
    if (ITEM.test(key)) {
      return itemAnswer(
        todos.find((todo) => todo.key === key),
        text
      );
    }
    return key === "message_type" && BREAKAGE.test(text)
      ? BUG_TYPE
      : probability(key, question, text, asks);
  });
};

export const stackJevReply = (request: JevRequest) =>
  jevReply(stackAnswers, request);

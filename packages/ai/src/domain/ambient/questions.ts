import type { Shortlisted } from "@avazal/ambient/domain/triggers/item-match";
import { Probability } from "@avazal/schema/ai/probability";
import type { ItemVerdict } from "@avazal/schema/ambient/triggers/item-list";
import { ItemMove } from "@avazal/schema/tasks/item-move";
import { Number as Num, Schema } from "effect";
import { Question } from "../questions";

const NEWEST =
  "Judge only the newest message: `message` in chat, or `email` in mail. Earlier messages are context.";

const messageType = Question.choice({
  instructions: `What kind of message is it? ${NEWEST}`,
  criteria: {
    bug: "Reports something in a product or system that is broken, failing, erroring or behaving wrongly.",
    question:
      "Asks for information or an explanation, without asking anyone to do work or make a change.",
    request:
      "Asks someone to do a task, make a decision, review, approve, send or change something.",
    feature_request:
      "Asks for a new capability or a change to how a product works, rather than a fix for something broken.",
    other:
      "Anything else: updates, announcements, thanks, social chat, acknowledgements, automated notices.",
  },
});

const isIncident = Question.noul({
  instructions: `Is this a live incident? ${NEWEST}`,
  criteria: {
    true: "Clear evidence, right now, of one of: production or a core service down or unreachable; customers unable to use the product; data lost or corrupted; a security incident such as a breach, a leaked credential or an account takeover.",
    false:
      "Anything less: a normal bug report, a single user's error, slowness, a deadline, an angry tone, 'ASAP', a feature request, or something already resolved in the thread.",
  },
});

const asksAction = Question.noul({
  instructions: `Does it ask someone for an answer, a decision or an action? ${NEWEST}`,
  criteria: {
    true: "A person is asked a question, asked to decide, or asked to do something, and it is still open.",
    false:
      "Nothing is asked of anyone: it informs, thanks, acknowledges, or the ask was already answered.",
  },
});

const aboutTopic = (topic: string) =>
  Question.noul({
    instructions: `Is the newest message about this topic: "${topic}"? ${NEWEST}`,
    criteria: {
      true: "The message is mainly about the topic, or reports, asks or decides something within it.",
      false:
        "The message is about something else, only mentions the topic in passing, or shares a word with it but not its meaning.",
    },
  });

const fitsRule = (prompt: string) =>
  Question.noul({
    instructions: `Would this rule want to act on the newest message? Rule: "${prompt}". Judge only whether the message is the kind of thing the rule watches for, not whether its action is possible. ${NEWEST}`,
    criteria: {
      true: "The message is the kind of thing the rule describes: it matches the situation the rule says it reacts to, even if worded differently.",
      false:
        "The message is about something else, only shares words with the rule, or the rule's action would make no sense for it.",
    },
  });

const PAIR =
  "Compare `message` with `earlier`, two messages from the same conversation.";

export const linkQuestions = {
  duplicate: Question.noul({
    instructions: `Do they report the same problem? ${PAIR}`,
    criteria: {
      true: "Both describe the same broken behaviour in the same product or system: the same symptom, the same feature, the same failure.",
      false:
        "Different problems, even from the same person or customer, or the same words about a different feature, or one is a follow-up rather than a new report.",
    },
  }),
  answers: Question.noul({
    instructions: `Does \`message\` answer or finish what \`earlier\` asked for? ${PAIR}`,
    criteria: {
      true: "`message` gives the answer, decision or result that `earlier` asked for, or says the requested work is done.",
      false:
        "`message` is about something else, only acknowledges the ask, asks a follow-up question, or says the work is still in progress.",
    },
  }),
} as const;

const itemMove = (key: string) =>
  Question.choice({
    instructions: `How does the newest message bear on the todo \`${key}\` in \`todos\`? Read negation and contrast: "not fixed", "still open", "not yet" never mean done. A todo for a different platform, page, person or part than the message names is unrelated, even when most words match. ${NEWEST}`,
    criteria: {
      done: "Says the work in this todo is now finished: fixed, shipped, sent, merged, launched, or works now.",
      doing:
        "Says work on this todo has started or is under way, but isn't finished.",
      blocked:
        "Says this todo is stuck: blocked, on hold, or waiting on someone or something.",
      reopen:
        "Says this todo, marked done, needs doing again: it broke again, regressed, went stale or must be redone.",
      none: "Is about this todo but doesn't change where it stands: asks about it, plans it, says it is not done or still open, or only mentions it.",
      unrelated:
        "Isn't about this todo: a different task, even one sharing words with it, or nothing to do with it.",
    },
  });

type AboutKey = `about_${number}`;
type ItemKey = `item_${number}`;

type PromptKey = `prompt_${number}`;

const aboutKey = (index: number): AboutKey => `about_${index + 1}`;

export const itemKey = (index: number): ItemKey => `item_${index + 1}`;

const promptKey = (index: number): PromptKey => `prompt_${index + 1}`;

export const promptQuestions = (prompts: readonly string[]) =>
  Object.fromEntries(
    prompts.map((prompt, index) => [promptKey(index), fitsRule(prompt)])
  ) as Readonly<Record<PromptKey, ReturnType<typeof fitsRule>>>;

export const ambientQuestions = (
  topics: readonly string[],
  prompts: readonly string[] = [],
  items: readonly unknown[] = []
) => ({
  message_type: messageType,
  is_incident: isIncident,
  asks_action: asksAction,
  ...(Object.fromEntries(
    topics.map((topic, index) => [aboutKey(index), aboutTopic(topic)])
  ) as Readonly<Record<AboutKey, ReturnType<typeof aboutTopic>>>),
  ...promptQuestions(prompts),
  ...(Object.fromEntries(
    items.map((_, index) => [itemKey(index), itemMove(itemKey(index))])
  ) as Readonly<Record<ItemKey, ReturnType<typeof itemMove>>>),
});

const MOVES = ItemMove.literals;

const isItemAnswer = Schema.is(itemMove("").answer);

const strongestMove = (probabilities: Readonly<Record<ItemMove, number>>) =>
  MOVES.reduce<ItemMove>(
    (best, move) => (probabilities[move] > probabilities[best] ? move : best),
    "none"
  );

const settled = (done: boolean, move: ItemMove) =>
  (done && move === "done") || (!done && move === "reopen");

export const itemVerdicts = (
  items: readonly Shortlisted[],
  answers: Readonly<Record<string, unknown>>
): readonly ItemVerdict[] =>
  items.flatMap(({ id, list, title, done }, index) => {
    const answer = answers[itemKey(index)];
    if (!isItemAnswer(answer)) {
      return [];
    }
    const { probabilities } = answer;
    const move = strongestMove(probabilities);
    return [
      {
        id,
        list,
        title,
        about: Probability.make(
          Num.clamp(1 - probabilities.unrelated, { minimum: 0, maximum: 1 })
        ),
        move: settled(done, move) ? "none" : move,
        moveP: probabilities[move],
      },
    ];
  });

const isProbability = Schema.is(Probability);

const answersBy =
  (keyOf: (index: number) => string) =>
  (
    texts: readonly string[],
    answers: Readonly<Record<string, unknown>>
  ): Readonly<Record<string, Probability>> =>
    Object.fromEntries(
      texts.flatMap((text, index) => {
        const answer = answers[keyOf(index)];
        return isProbability(answer) ? [[text, answer]] : [];
      })
    );

export const topicAnswers = answersBy(aboutKey);

export const promptAnswers = answersBy(promptKey);

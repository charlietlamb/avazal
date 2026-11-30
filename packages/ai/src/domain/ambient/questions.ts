import { Probability } from "@avazal/schema/ai/probability";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import { Schema } from "effect";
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

type AboutKey = `about_${number}`;

const aboutKey = (index: number): AboutKey => `about_${index + 1}`;

export const ambientQuestions = (topics: readonly string[]) => ({
  message_type: messageType,
  is_incident: isIncident,
  asks_action: asksAction,
  ...(Object.fromEntries(
    topics.map((topic, index) => [aboutKey(index), aboutTopic(topic)])
  ) as Readonly<Record<AboutKey, ReturnType<typeof aboutTopic>>>),
});

const isProbability = Schema.is(Probability);

export const topicAnswers = (
  topics: readonly string[],
  answers: Readonly<Record<string, unknown>>
): Readonly<Record<string, Probability>> =>
  Object.fromEntries(
    topics.flatMap((topic, index) => {
      const answer = answers[aboutKey(index)];
      return isProbability(answer) ? [[topic, answer]] : [];
    })
  );

export const answeredTopics = (
  topics: readonly string[],
  answers: Readonly<Record<string, unknown>>
): readonly string[] => {
  const answered = topicAnswers(topics, answers);
  return topics.filter(
    (topic) => (answered[topic] ?? 0) >= DEFAULT_AMBIENT_POLICY.thresholds.about
  );
};

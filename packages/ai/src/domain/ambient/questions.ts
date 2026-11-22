import { Question } from "../questions";

const NEWEST =
  "Judge only the newest message: `message` in chat, `email` in mail. Earlier messages are context.";

export const messageType = Question.choice({
  instructions: `What kind of message is the newest message? ${NEWEST}`,
  criteria: {
    bug: "Reports that something is broken, erroring, wrong or behaving unexpectedly in a product or system.",
    question:
      "Asks for information, an explanation or an opinion, without asking anyone to do work.",
    request:
      "Asks someone to do something: a task, a change, a review, a decision, access, or to send something.",
    feature_request:
      "Asks for a new capability or an improvement to how a product works, rather than reporting a fault.",
    other:
      "Anything else: updates, announcements, thanks, acknowledgements, chatter and automated notifications.",
  },
});

export const incident = Question.noul({
  instructions: `Does the newest message give evidence of a live incident? ${NEWEST}`,
  criteria: {
    true: "Evidence that right now production or a core service is down or unreachable, customers cannot use the product, data is lost or corrupted, or there is a security incident such as a breach, a leaked credential or an account takeover.",
    false:
      "A normal bug report, a single user's error, slowness, a deadline, an angry tone, 'ASAP', a feature request, a hypothetical, or something the thread shows is already resolved.",
  },
});

export const asksAction = Question.noul({
  instructions: `Does the newest message ask someone for an answer, a decision or an action? ${NEWEST}`,
  criteria: {
    true: "It asks a question that expects an answer, requests a decision, or asks someone to do something.",
    false:
      "It informs, thanks, acknowledges, announces, or answers someone else, and asks nobody for anything.",
  },
});

export const LABEL_QUESTIONS = {
  message_type: messageType,
  is_incident: incident,
  asks_action: asksAction,
};

import { Question } from "@avazal/jev/question";

export const ASKS_THRESHOLD = 0.75;

export const NEWEST =
  "Judge only the newest message: `message` in chat, or `email` in mail. Earlier messages are context.";

const FOLLOWING =
  "`ask` is an open ask and `message` came after it in the same conversation.";

export const asksAction = Question.noul({
  instructions: `Does it ask someone for an answer, a decision or an action? ${NEWEST}`,
  criteria: {
    true: "A person is asked a question, asked to decide, or asked to do something, and it is still open.",
    false:
      "Nothing is asked of anyone: it informs, thanks, acknowledges, or the ask was already answered.",
  },
});

export const requestsWork = Question.noul({
  instructions: `Does it ask someone to get something done, rather than for information or an opinion? ${NEWEST}`,
  criteria: {
    true: "Someone is asked to do, fix, build, send or change something.",
    false:
      "It asks only for information, an explanation or an opinion, or asks nothing at all.",
  },
});

export const answers = Question.noul({
  instructions: `Does \`message\` answer \`ask\`? ${FOLLOWING}`,
  criteria: {
    true: "`message` gives the answer, decision or result that `ask` asked for, or says the requested work is done.",
    false:
      "`message` is about something else, only acknowledges the ask, asks a follow-up question, or says the work is still in progress.",
  },
});

export const withdraws = Question.noul({
  instructions: `Does whoever wrote \`ask\` take it back in \`message\`? ${FOLLOWING}`,
  criteria: {
    true: "The asker no longer needs it: never mind, sorted, figured it out, no longer needed.",
    false:
      "The ask still stands, someone else wrote `message`, or `message` is about something else.",
  },
});

export const followingAsk = (ask: string, message: string) => ({
  ask,
  message,
});

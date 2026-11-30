import {
  type JevAnswers,
  type JevRequest,
  jevReply,
} from "@avazal/ai/services/jev/jev-memory";
import { Record } from "effect";

const ASKS = /\?/;

const probability = (key: string, asks: boolean) => {
  if (key === "needs_reply") {
    return asks ? 0.92 : 0.08;
  }
  return key === "from_person" ? 0.95 : 0.04;
};

const stackAnswers: JevAnswers = ({ questions, state }) => {
  const asks = ASKS.test(JSON.stringify(state));
  return Record.map(questions, (_, key) => probability(key, asks));
};

export const stackJevReply = (request: JevRequest) =>
  jevReply(stackAnswers, request);

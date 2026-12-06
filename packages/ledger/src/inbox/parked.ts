import type { AskChain } from "../schema/inbox";
import type { AskFacts } from "./facts";

export const parkedOn = (facts: AskFacts): AskChain | undefined => {
  const request = facts.request ?? facts.chainAtAnswer !== undefined;
  return facts.answer?.by === "answered" && request
    ? facts.chainSinceAnswer
    : undefined;
};

import type { Probability } from "@avazal/schema/ai/probability";
import type { Tab } from "@avazal/schema/mail/ai";

export const NEEDS_REPLY_THRESHOLD = 0.65;
export const AUTOMATED_AT_MOST = 0.3;

export interface TabInput {
  readonly automated: boolean;
  readonly fromPerson: Probability | null;
  readonly needsReply: Probability | null;
}

export const tabOf = ({ automated, fromPerson, needsReply }: TabInput): Tab => {
  if (automated) {
    return "updates";
  }
  if (fromPerson === null) {
    return "other";
  }
  if (fromPerson <= AUTOMATED_AT_MOST) {
    return "updates";
  }
  return needsReply !== null && needsReply >= NEEDS_REPLY_THRESHOLD
    ? "needs_reply"
    : "other";
};

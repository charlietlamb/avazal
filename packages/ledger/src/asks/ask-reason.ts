import { Schema } from "effect";
import type { AskReason } from "../schema/inbox";

export const StoredAskReason = Schema.Literal("mention", "thread", "review");
type StoredAskReason = typeof StoredAskReason.Type;

export const storedAskReason = (reason: AskReason): StoredAskReason =>
  reason === "pr" || reason === "issue" ? "review" : reason;

export const readAskReason = (
  reason: StoredAskReason,
  type: string
): AskReason => {
  if (reason !== "review") {
    return reason;
  }
  switch (type) {
    case "github.pull_request.opened":
    case "github.review.changes_requested":
      return "pr";
    case "linear.issue.assigned":
    case "linear.issue.moved":
      return "issue";
    default:
      return reason;
  }
};

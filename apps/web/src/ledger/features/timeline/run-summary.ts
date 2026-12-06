import type { EventView } from "@/ledger/api/contract/event";

type Summarize = (events: readonly EventView[]) => string;

const count =
  (one: string, many: string): Summarize =>
  (events) =>
    `${events.length} ${events.length === 1 ? one : many}`;

const movedTo: Summarize = (events) =>
  `moved to ${events.at(-1)?.data?.state ?? "a new state"}`;

const SUMMARIES: Readonly<Record<string, Summarize>> = {
  "slack.message.posted": count("reply", "replies"),
  "linear.issue.moved": movedTo,
  "linear.comment.created": count("comment", "comments"),
  "github.commit.pushed": count("commit", "commits"),
  "github.pull_request.pushed": count("push", "pushes"),
  "github.comment.created": count("comment", "comments"),
  "github.review.approved": count("approval", "approvals"),
  "github.review.commented": count("review", "reviews"),
};

const OTHER = count("other event", "other events");

const groupByType = (events: readonly EventView[]) =>
  Map.groupBy(events, (event) =>
    event.type in SUMMARIES ? event.type : "other"
  );

export const runSummary = (events: readonly EventView[]): string =>
  [...groupByType(events)]
    .map(([type, group]) => (SUMMARIES[type] ?? OTHER)(group))
    .join(", ");

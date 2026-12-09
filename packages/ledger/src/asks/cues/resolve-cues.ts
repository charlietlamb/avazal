import { Option } from "effect";
import { isAgentEvent } from "../../schema/agent-actor";
import type { AskKind, AskReason, Resolution } from "../../schema/inbox";
import type { JsonPath } from "../../sources/generic/mapping";
import { GITHUB_APP_KIND, LINEAR_APP_KIND } from "../../sources/source-kind";
import { statedOf } from "../../work/lifecycle-state";
import { addresseesOf, type CueEvent } from "./addressees";
import { Addressing, type Judged, NO_JUDGE } from "./ask-cue";

type Resolver = "addressee" | "teammate" | "asker";

export interface ResolveCue {
  readonly about?: Addressing;
  readonly accepts?: (ask: AskParties, event: CueEvent) => boolean;
  readonly askKind: AskKind;
  readonly by: Resolver | "anyone";
  readonly judge: Judged<"required", "answers" | "withdraws">;
  readonly resolvedAs: Resolution;
  readonly types: readonly string[];
}

export interface AskParties {
  readonly addressee: string;
  readonly asker: string;
  readonly eventType?: string;
  readonly kind: AskKind;
  readonly reason?: AskReason;
}

const POSTED = [
  "slack.message.posted",
  "gmail.message.sent",
  "gmail.message.received",
];

export const isGitHubCue = ({ sourceKind }: CueEvent) =>
  sourceKind === "github" || sourceKind === GITHUB_APP_KIND;

const reviewRequest = ({ reason }: AskParties) =>
  reason !== "pr" && reason !== "issue";

export const LINEAR_ISSUE_CUES = [
  "linear.issue.assigned",
  "linear.issue.moved",
  "linear.issue.priority_changed",
];

const issueWithdrawn = (ask: AskParties, { data, sourceKind }: CueEvent) =>
  ask.reason === "issue" &&
  sourceKind === LINEAR_APP_KIND &&
  (data.assigneeId === null ||
    (typeof data.assigneeId === "string" &&
      data.assigneeId !== "" &&
      `linear:user:${data.assigneeId}` !== ask.addressee) ||
    linearIssueActionable(data) === false);

export const RESOLVE_CUES: readonly ResolveCue[] = [
  {
    askKind: "reply",
    types: POSTED,
    by: "addressee",
    judge: NO_JUDGE,
    resolvedAs: "answered",
  },
  {
    askKind: "reply",
    types: POSTED,
    by: "teammate",
    judge: { _tag: "required", question: "answers" },
    resolvedAs: "teammate",
  },
  {
    askKind: "reply",
    types: POSTED,
    by: "asker",
    judge: { _tag: "required", question: "withdraws" },
    resolvedAs: "withdrawn",
  },
  {
    askKind: "decide",
    types: [
      "github.review.approved",
      "github.review.changes_requested",
      "github.review.commented",
    ],
    by: "addressee",
    accepts: reviewRequest,
    judge: NO_JUDGE,
    resolvedAs: "answered",
  },
  {
    askKind: "decide",
    types: ["github.pull_request.merged"],
    by: "anyone",
    accepts: ({ reason }, event) =>
      reason !== "issue" && (reason !== "pr" || isGitHubCue(event)),
    judge: NO_JUDGE,
    resolvedAs: "answered",
  },
  {
    askKind: "decide",
    types: ["github.pull_request.closed"],
    by: "anyone",
    accepts: ({ reason }, event) =>
      reason !== "issue" && (reason !== "pr" || isGitHubCue(event)),
    judge: NO_JUDGE,
    resolvedAs: "withdrawn",
  },
  {
    askKind: "decide",
    types: ["github.pull_request.review_request_removed"],
    by: "anyone",
    accepts: reviewRequest,
    about: Addressing.Field({
      path: "$.data.requestedReviewer" as JsonPath,
      template: "{$}",
    }),
    judge: NO_JUDGE,
    resolvedAs: "withdrawn",
  },
  {
    askKind: "decide",
    types: ["github.pull_request.review_requested"],
    by: "anyone",
    accepts: (ask, event) =>
      ask.reason === "pr" &&
      isGitHubCue(event) &&
      ask.eventType === "github.review.changes_requested" &&
      event.data.requestedReviewer === ask.asker,
    judge: NO_JUDGE,
    resolvedAs: "answered",
  },
  {
    askKind: "decide",
    types: LINEAR_ISSUE_CUES,
    by: "anyone",
    accepts: issueWithdrawn,
    judge: NO_JUDGE,
    resolvedAs: "withdrawn",
  },
];

const resolverOf = (ask: AskParties, actor: string | undefined) => {
  if (actor === undefined) {
    return;
  }
  if (actor === ask.addressee) {
    return "addressee";
  }
  return actor === ask.asker ? "asker" : "teammate";
};

const matches = (cue: ResolveCue, ask: AskParties, event: CueEvent) =>
  cue.askKind === ask.kind &&
  cue.types.includes(event.type) &&
  (cue.accepts?.(ask, event) ?? true) &&
  (cue.by === "anyone" ||
    (!isAgentEvent(event) && cue.by === resolverOf(ask, event.actor))) &&
  (cue.about === undefined ||
    addresseesOf(event, cue.about, Option.none()).includes(ask.addressee));

export const resolveCueOf = (ask: AskParties, event: CueEvent) =>
  Option.fromNullable(RESOLVE_CUES.find((cue) => matches(cue, ask, event)));

const WORK_RESOLVE = [
  { type: "github.pull_request.merged", board: "shipped" },
  { type: "github.pull_request.closed", board: "closed" },
  { type: "github.pull_request.reopened", board: "open" },
  { type: "linear.issue.moved", state: "completed", board: "shipped" },
  { type: "linear.issue.moved", state: "done", board: "shipped" },
  { type: "linear.issue.moved", state: "closed", board: "closed" },
  { type: "linear.issue.moved", state: "canceled", board: "canceled" },
  { type: "linear.issue.moved", state: "cancelled", board: "canceled" },
] as const;

export const linearIssueId = (
  data: Readonly<Record<string, unknown>> | undefined
) =>
  typeof data?.linearId === "string" && data.linearId !== ""
    ? data.linearId
    : undefined;

export const workResolveTypes = [
  ...new Set(WORK_RESOLVE.map((cue) => cue.type)),
];

export const workResolveCueOf = (type: string, data: unknown) => {
  const state = statedOf(data);
  return (
    WORK_RESOLVE.find(
      (cue) => cue.type === type && (!("state" in cue) || cue.state === state)
    )?.board ??
    (type === "linear.issue.moved" && state !== undefined ? "open" : undefined)
  );
};

export const linearIssueActionable = (data: CueEvent["data"]) => {
  const board = workResolveCueOf("linear.issue.moved", data);
  if (board !== undefined && board !== "open") {
    return;
  }
  if (statedOf(data) === "started" || data.priorityNumber === 1) {
    return true;
  }
  if (board === "open" && typeof data.priorityNumber === "number") {
    return false;
  }
};

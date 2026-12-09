import type { TodoStatus } from "@avazal/ui/components/todo-status/todo-status-icon";
import type { EventView } from "@/ledger/api/contract/event";
import type {
  GithubState,
  PullRequestStatus,
} from "@/ledger/components/state-icon/github-state";

export type WorkState = TodoStatus | GithubState;

export const STATE_LABEL: Readonly<Record<TodoStatus, string>> = {
  triage: "Triage",
  backlog: "Backlog",
  todo: "Todo",
  doing: "In progress",
  review: "In review",
  done: "Done",
  canceled: "Canceled",
  blocked: "Blocked",
};

const LINEAR_TYPE = new Map<string, TodoStatus>([
  ["triage", "triage"],
  ["backlog", "backlog"],
  ["unstarted", "todo"],
  ["started", "doing"],
  ["completed", "done"],
  ["canceled", "canceled"],
]);

const BY_TYPE: Readonly<Record<string, WorkState>> = {
  "github.issue.opened": "issue-open",
  "github.issue.reopened": "issue-open",
  "vercel.deployment.succeeded": "done",
  "vercel.deployment.failed": "blocked",
  "slack.deployment.started": "doing",
  "slack.deployment.succeeded": "done",
  "slack.deployment.failed": "blocked",
};

export const pullRequestStatusOf = ({
  type,
  data,
}: Pick<EventView, "data" | "type">): PullRequestStatus => {
  if (type === "github.pull_request.merged" || data?.state === "merged") {
    return "merged";
  }
  if (type === "github.pull_request.closed" || data?.state === "closed") {
    return "closed";
  }
  return data?.draft === true ? "draft" : "open";
};

export const linearIconOf = (stateType: unknown) =>
  typeof stateType === "string"
    ? LINEAR_TYPE.get(stateType.toLowerCase())
    : undefined;

export const workStateOf = (
  event: Pick<EventView, "data" | "type">
): WorkState | undefined => {
  if (event.type.startsWith("linear.issue.")) {
    return linearIconOf(event.data?.stateType);
  }
  if (event.type.startsWith("github.pull_request.")) {
    return `pr-${pullRequestStatusOf(event)}`;
  }
  if (event.type === "github.issue.closed") {
    return event.data?.stateReason === "not_planned"
      ? "issue-not-planned"
      : "issue-closed";
  }
  return BY_TYPE[event.type];
};

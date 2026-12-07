import type { TodoStatus } from "@avazal/ui/components/todo-status/todo-status-icon";
import type { EventView } from "@/ledger/api/contract/event";
import type {
  GithubState,
  PullRequestStatus,
} from "@/ledger/components/state-icon/github-state";

export type WorkState = TodoStatus | GithubState;

const LINEAR_TYPE: Readonly<Record<string, TodoStatus>> = {
  triage: "triage",
  backlog: "backlog",
  unstarted: "todo",
  started: "doing",
  completed: "done",
  canceled: "canceled",
};

const BY_TYPE: Readonly<Record<string, WorkState>> = {
  "github.issue.opened": "issue-open",
  "github.issue.reopened": "issue-open",
  "vercel.deployment.succeeded": "done",
  "vercel.deployment.failed": "blocked",
};

export const pullRequestStatusOf = ({
  type,
  data,
}: EventView): PullRequestStatus => {
  if (type === "github.pull_request.merged" || data?.state === "merged") {
    return "merged";
  }
  if (type === "github.pull_request.closed" || data?.state === "closed") {
    return "closed";
  }
  return data?.draft === true ? "draft" : "open";
};

const linearStateOf = (stateType: unknown) =>
  typeof stateType === "string" ? LINEAR_TYPE[stateType] : undefined;

export const workStateOf = (event: EventView): WorkState | undefined => {
  if (event.type.startsWith("linear.issue.")) {
    return linearStateOf(event.data?.stateType);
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

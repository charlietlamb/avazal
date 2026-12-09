import { cast, type Issue, issues, type Who } from "./cast";

export type IssueState = "unstarted" | "started" | "completed" | "canceled";

const STATE_NAMES: Readonly<Record<IssueState, string>> = {
  unstarted: "Todo",
  started: "In Progress",
  completed: "Done",
  canceled: "Canceled",
};

export const LINEAR_TEAM = "lin-team-eng";

const issueId = (issue: Issue) => `lin-issue-${issue}`;

const actorOf = (who: Who) => ({
  id: cast[who].linear,
  type: "user",
  name: cast[who].name,
  avatarUrl: `https://linear.app/avatars/${cast[who].linear}.png`,
});

const urlOf = (issue: Issue) =>
  `https://linear.app/avazal/issue/${issues[issue].key}`;

const issueData = (
  issue: Issue,
  state: IssueState,
  assignee: Who,
  createdAt: string,
  at: string,
  priority?: number
) => ({
  id: issueId(issue),
  identifier: issues[issue].key,
  title: issues[issue].title,
  description: `Customer impact: ${issues[issue].title}.`,
  priorityLabel: priority === 1 ? "Urgent" : "High",
  priority,
  createdAt,
  updatedAt: at,
  state: { name: STATE_NAMES[state], type: state },
  assignee: { id: cast[assignee].linear, name: cast[assignee].name },
  team: { key: "ENG" },
  teamId: LINEAR_TEAM,
  labels: [{ name: "customer" }],
});

export interface IssueChange {
  readonly actor: Who;
  readonly assignee: Who;
  readonly at: string;
  readonly createdAt: string;
  readonly from?: IssueState;
  readonly priority?: number;
  readonly state: IssueState;
}

export const issueEvent = (
  organizationId: string,
  issue: Issue,
  change: IssueChange
) => ({
  action: change.from === undefined ? "create" : "update",
  type: "Issue",
  organizationId,
  actor: actorOf(change.actor),
  createdAt: change.at,
  url: urlOf(issue),
  ...(change.from === undefined
    ? {}
    : { updatedFrom: { stateId: `state-${change.from}` } }),
  data: issueData(
    issue,
    change.state,
    change.assignee,
    change.createdAt,
    change.at,
    change.priority
  ),
});

export const commentEvent = (
  organizationId: string,
  issue: Issue,
  comment: { readonly by: Who; readonly id: string; readonly body: string },
  at: string
) => ({
  action: "create",
  type: "Comment",
  organizationId,
  actor: actorOf(comment.by),
  createdAt: at,
  url: `${urlOf(issue)}#comment-${comment.id}`,
  data: {
    id: comment.id,
    body: comment.body,
    createdAt: at,
    issue: {
      id: issueId(issue),
      identifier: issues[issue].key,
      title: issues[issue].title,
      teamId: LINEAR_TEAM,
    },
  },
});

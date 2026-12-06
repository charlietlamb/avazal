import { cast, type Issue, issues, type Who } from "./cast";

export type IssueState = "unstarted" | "started" | "completed" | "canceled";

const STATE_NAMES: Readonly<Record<IssueState, string>> = {
  unstarted: "Todo",
  started: "In Progress",
  completed: "Done",
  canceled: "Canceled",
};

const LINEAR_ORG = "lin-org-avazal";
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
  at: string
) => ({
  id: issueId(issue),
  identifier: issues[issue].key,
  title: issues[issue].title,
  description: `Customer impact: ${issues[issue].title}.`,
  priorityLabel: "High",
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
  readonly state: IssueState;
}

export const issueEvent = (issue: Issue, change: IssueChange) => ({
  action: change.from === undefined ? "create" : "update",
  type: "Issue",
  organizationId: LINEAR_ORG,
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
    change.at
  ),
});

export const commentEvent = (
  issue: Issue,
  who: Who,
  id: string,
  body: string,
  at: string
) => ({
  action: "create",
  type: "Comment",
  organizationId: LINEAR_ORG,
  actor: actorOf(who),
  createdAt: at,
  url: `${urlOf(issue)}#comment-${id}`,
  data: {
    id,
    body,
    createdAt: at,
    issue: {
      id: issueId(issue),
      identifier: issues[issue].key,
      title: issues[issue].title,
      teamId: LINEAR_TEAM,
    },
  },
});

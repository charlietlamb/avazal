import type { Identity } from "./hard-roster";
import { slugify } from "./hard-sample";
import type { Writer } from "./hard-writer";

export interface Issue {
  readonly key: string;
  readonly team: string;
  readonly title: string;
  readonly workspace: string;
}

export const issueSubject = (key: string) => `linear:${key}`;

export const issueUrl = ({ workspace, key, title }: Issue) =>
  `https://linear.app/${workspace}/issue/${key}/${slugify(title)}`;

interface IssueChange {
  readonly actor: Identity;
  readonly assignee: Identity;
  readonly at: number;
  readonly creator: Identity;
  readonly issue: Issue;
  readonly state: string;
  readonly text?: string;
}

export const writeIssue = (
  write: Writer,
  kind: string,
  type: "linear.issue.created" | "linear.issue.updated",
  change: IssueChange
) =>
  write(kind, "generic", change.at, {
    type,
    subject: issueSubject(change.issue.key),
    url: issueUrl(change.issue),
    actor: change.actor.actor,
    title: change.issue.title,
    ...(change.text ? { text: change.text } : {}),
    data: {
      actor: { name: change.actor.name, email: change.actor.email },
      identifier: change.issue.key,
      title: change.issue.title,
      team: change.issue.team,
      state: change.state,
      creatorEmail: change.creator.email,
      assigneeEmail: change.assignee.email,
    },
  });

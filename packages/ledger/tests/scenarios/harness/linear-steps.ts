import type { Issue, Who } from "../org/cast";
import {
  commentEvent,
  type IssueState,
  issueEvent,
} from "../org/linear-events";
import type { Org } from "./synthetic-org";
import { isoAt, type When } from "./timeline";

const store = (org: Org, body: { readonly type: string }) => {
  org.tick.value += 1;
  return org.transport.linear(
    body,
    `0a1b2c3d-0000-4000-8000-${String(org.tick.value).padStart(12, "0")}`
  );
};

export const createIssue = (
  org: Org,
  issue: Issue,
  actor: Who,
  assignee: Who,
  at: When,
  priority?: number
) => {
  const createdAt = isoAt(org.start, at);
  org.issues.set(issue, { assignee, createdAt, priority, state: "unstarted" });
  return store(
    org,
    issueEvent(org.linearOrganization, issue, {
      actor,
      assignee,
      at: createdAt,
      createdAt,
      state: "unstarted",
      priority,
    })
  );
};

export const moveIssue = (
  org: Org,
  issue: Issue,
  actor: Who,
  state: IssueState,
  at: When
) => {
  const facts = org.issues.get(issue);
  if (facts === undefined) {
    throw new Error(`${issue} was never created`);
  }
  org.issues.set(issue, { ...facts, state });
  return store(
    org,
    issueEvent(org.linearOrganization, issue, {
      actor,
      assignee: facts.assignee,
      at: isoAt(org.start, at),
      createdAt: facts.createdAt,
      from: facts.state,
      priority: facts.priority,
      state,
    })
  );
};

export const commentOn = (
  org: Org,
  issue: Issue,
  who: Who,
  body: string,
  at: When
) => {
  org.tick.value += 1;
  return store(
    org,
    commentEvent(
      org.linearOrganization,
      issue,
      { by: who, id: `lin-comment-${org.tick.value}`, body },
      isoAt(org.start, at)
    )
  );
};

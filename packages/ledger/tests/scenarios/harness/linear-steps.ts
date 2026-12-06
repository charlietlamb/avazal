import { Effect } from "effect";
import { IntakeStore } from "../../../src/intake/store/intake-store";
import type { Issue, Who } from "../org/cast";
import {
  commentEvent,
  type IssueState,
  issueEvent,
  LINEAR_TEAM,
} from "../org/linear-events";
import { arrive } from "./settle";
import type { Org } from "./synthetic-org";
import { isoAt, type When } from "./timeline";

const store = (org: Org, body: { readonly type: string }) => {
  org.tick.value += 1;
  const deliveryKey = `lin-delivery-${org.tick.value}`;
  return arrive(
    Effect.flatMap(IntakeStore, (intake) =>
      intake.store(org.id, {
        sourceId: org.linear,
        target: LINEAR_TEAM,
        deliveryKey,
        payload: {
          body: JSON.stringify(body),
          headers: {
            "linear-event": body.type,
            "linear-delivery": deliveryKey,
          },
        },
      })
    )
  );
};

export const createIssue = (
  org: Org,
  issue: Issue,
  actor: Who,
  assignee: Who,
  at: When
) => {
  const createdAt = isoAt(org.start, at);
  org.issues.set(issue, { assignee, createdAt, state: "unstarted" });
  return store(
    org,
    issueEvent(issue, {
      actor,
      assignee,
      at: createdAt,
      createdAt,
      state: "unstarted",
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
    issueEvent(issue, {
      actor,
      assignee: facts.assignee,
      at: isoAt(org.start, at),
      createdAt: facts.createdAt,
      from: facts.state,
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
      issue,
      who,
      `lin-comment-${org.tick.value}`,
      body,
      isoAt(org.start, at)
    )
  );
};

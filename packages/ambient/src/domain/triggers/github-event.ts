import type { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import {
  GithubRepositoryId,
  type IssueEvent,
  type PullRequestEvent,
} from "@avazal/schema/ambient/triggers/github-when";
import { Option, Schema } from "effect";
import {
  CommentPayload,
  type Enveloped,
  IssuePayload,
  PullRequestPayload,
  ReviewPayload,
} from "./github-payloads";

type Kind =
  | { readonly family: "pullRequests"; readonly event: PullRequestEvent }
  | { readonly family: "issues"; readonly event: IssueEvent };

interface Subject {
  readonly html_url: string;
  readonly number: number;
  readonly title: string;
}

const PULL_ACTIONS = new Map<string, PullRequestEvent>([
  ["opened", "opened"],
  ["synchronize", "pushed"],
  ["ready_for_review", "ready"],
  ["review_requested", "review_requested"],
]);

const REVIEW_STATES = new Map<string, PullRequestEvent>([
  ["approved", "approved"],
  ["changes_requested", "changes_requested"],
  ["commented", "commented"],
]);

const ISSUE_ACTIONS = new Map<string, IssueEvent>([
  ["opened", "opened"],
  ["labeled", "labeled"],
  ["assigned", "assigned"],
  ["closed", "closed"],
  ["reopened", "reopened"],
]);

const pullKind = (action: string, merged: boolean | undefined) => {
  if (action === "closed") {
    return Option.some<PullRequestEvent>(merged === true ? "merged" : "closed");
  }
  return Option.fromNullable(PULL_ACTIONS.get(action));
};

const eventOf = (
  deliveryId: string,
  { installation, repository, sender }: Enveloped,
  { html_url, number, title }: Subject,
  branch: string | null,
  kind: Kind
): Option.Option<GithubEvent> =>
  sender.type === "Bot"
    ? Option.none()
    : Option.some({
        ...kind,
        deliveryId,
        installationId: String(installation.id),
        repositoryId: GithubRepositoryId.make(String(repository.id)),
        repositoryName: repository.full_name,
        branch,
        number,
        title,
        url: html_url,
        actor: { login: sender.login, type: sender.type },
      });

const asPull = (event: Option.Option<PullRequestEvent>): Option.Option<Kind> =>
  Option.map(event, (value) => ({ family: "pullRequests", event: value }));

const pullRequest = (payload: unknown, deliveryId: string) =>
  Option.flatMap(
    Schema.decodeUnknownOption(PullRequestPayload)(payload),
    (read) =>
      Option.flatMap(
        asPull(pullKind(read.action, read.pull_request.merged)),
        (kind) =>
          eventOf(
            deliveryId,
            read,
            read.pull_request,
            read.pull_request.base.ref,
            kind
          )
      )
  );

const review = (payload: unknown, deliveryId: string) =>
  Option.flatMap(Schema.decodeUnknownOption(ReviewPayload)(payload), (read) =>
    Option.flatMap(
      read.action === "submitted"
        ? asPull(
            Option.fromNullable(
              REVIEW_STATES.get(read.review.state.toLowerCase())
            )
          )
        : Option.none(),
      (kind) =>
        eventOf(
          deliveryId,
          read,
          read.pull_request,
          read.pull_request.base.ref,
          kind
        )
    )
  );

const issue = (payload: unknown, deliveryId: string) =>
  Option.flatMap(Schema.decodeUnknownOption(IssuePayload)(payload), (read) =>
    Option.flatMap(
      Option.fromNullable(ISSUE_ACTIONS.get(read.action)),
      (event) =>
        eventOf(deliveryId, read, read.issue, null, { family: "issues", event })
    )
  );

const comment = (payload: unknown, deliveryId: string) =>
  Option.flatMap(Schema.decodeUnknownOption(CommentPayload)(payload), (read) =>
    read.action === "created"
      ? eventOf(
          deliveryId,
          read,
          read.issue,
          null,
          read.issue.pull_request === undefined
            ? { family: "issues", event: "commented" }
            : { family: "pullRequests", event: "commented" }
        )
      : Option.none()
  );

const READERS = new Map([
  ["pull_request", pullRequest],
  ["pull_request_review", review],
  ["issues", issue],
  ["issue_comment", comment],
]);

export const githubEventOf = (
  name: string,
  payload: unknown,
  deliveryId: string
): Option.Option<GithubEvent> =>
  Option.flatMap(Option.fromNullable(READERS.get(name)), (read) =>
    read(payload, deliveryId)
  );

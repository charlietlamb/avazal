import { Option, Schema } from "effect";
import type { GithubEvent } from "../schema/github-event";
import {
  GithubRepositoryId,
  type IssueEvent,
  type PullRequestEvent,
} from "../schema/github-when";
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

interface Flags {
  readonly draft: boolean;
  readonly external: boolean;
}

interface Pull extends Subject {
  readonly base: {
    readonly ref: string;
    readonly repo: { readonly id: number };
  };
  readonly draft?: boolean | undefined;
  readonly head: { readonly repo: { readonly id: number } | null };
}

export interface Origin {
  readonly deliveryId: string;
  readonly ownLogin: Option.Option<string>;
}

const NO_FLAGS: Flags = { draft: false, external: false };

export const PULL_ACTIONS = new Map<string, PullRequestEvent>([
  ["opened", "opened"],
  ["reopened", "reopened"],
  ["converted_to_draft", "drafted"],
  ["synchronize", "pushed"],
  ["ready_for_review", "ready"],
  ["review_requested", "review_requested"],
]);

export const REVIEW_STATES = new Map<string, PullRequestEvent>([
  ["approved", "approved"],
  ["changes_requested", "changes_requested"],
  ["commented", "commented"],
]);

export const ISSUE_ACTIONS = new Map<string, IssueEvent>([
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

const flagsOf = ({ draft, head, base }: Pull): Flags => ({
  draft: draft === true,
  external: head.repo === null || head.repo.id !== base.repo.id,
});

export const isOwn = ({ ownLogin }: Origin, login: string) =>
  Option.exists(ownLogin, (own) => own === login);

const eventOf = (
  origin: Origin,
  { installation, repository, sender }: Enveloped,
  { html_url, number, title }: Subject,
  branch: string | null,
  kind: Kind,
  flags: Flags
): Option.Option<GithubEvent> =>
  isOwn(origin, sender.login)
    ? Option.none()
    : Option.some({
        ...kind,
        ...flags,
        deliveryId: origin.deliveryId,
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

const pullEvent = (
  origin: Origin,
  read: Enveloped & { readonly pull_request: Pull },
  kind: Option.Option<Kind>
) =>
  Option.flatMap(kind, (found) =>
    eventOf(
      origin,
      read,
      read.pull_request,
      read.pull_request.base.ref,
      found,
      flagsOf(read.pull_request)
    )
  );

const pullRequest = (payload: unknown, origin: Origin) =>
  Option.flatMap(
    Schema.decodeUnknownOption(PullRequestPayload)(payload),
    (read) =>
      pullEvent(
        origin,
        read,
        asPull(pullKind(read.action, read.pull_request.merged))
      )
  );

const review = (payload: unknown, origin: Origin) =>
  Option.flatMap(Schema.decodeUnknownOption(ReviewPayload)(payload), (read) =>
    pullEvent(
      origin,
      read,
      read.action === "submitted"
        ? asPull(
            Option.fromNullable(
              REVIEW_STATES.get(read.review.state.toLowerCase())
            )
          )
        : Option.none()
    )
  );

const issue = (payload: unknown, origin: Origin) =>
  Option.flatMap(Schema.decodeUnknownOption(IssuePayload)(payload), (read) =>
    Option.flatMap(
      Option.fromNullable(ISSUE_ACTIONS.get(read.action)),
      (event) =>
        eventOf(
          origin,
          read,
          read.issue,
          null,
          { family: "issues", event },
          NO_FLAGS
        )
    )
  );

const comment = (payload: unknown, origin: Origin) =>
  Option.flatMap(Schema.decodeUnknownOption(CommentPayload)(payload), (read) =>
    read.action === "created"
      ? eventOf(
          origin,
          read,
          read.issue,
          null,
          read.issue.pull_request === undefined
            ? { family: "issues", event: "commented" }
            : { family: "pullRequests", event: "commented" },
          NO_FLAGS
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
  origin: Origin
): Option.Option<GithubEvent> =>
  Option.flatMap(Option.fromNullable(READERS.get(name)), (read) =>
    read(payload, origin)
  );

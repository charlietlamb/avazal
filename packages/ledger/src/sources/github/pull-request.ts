import { Effect, Option, Schema } from "effect";
import { authored, clip } from "./authored";
import type { ContainedPulls } from "./contained-pulls";
import {
  actorKey,
  commitSubject,
  drafted,
  type Mapper,
  occurred,
  pullSubject,
} from "./drafted";
import { PullRequestPayload, ReviewPayload } from "./github-payloads";
import { pullKind, reviewKind } from "./kinds";

type Pull = typeof PullRequestPayload.Type.pull_request;

const occurredAt = (kind: string, pull: Pull) =>
  ({
    opened: pull.created_at,
    closed: pull.closed_at,
    merged: pull.merged_at,
  })[kind] ?? pull.updated_at;

const keySuffix = (kind: string, pull: Pull, requestee: string) =>
  ({
    review_requested: `${kind}:${requestee}:${pull.updated_at}`,
    review_request_removed: `${kind}:${requestee}:${pull.updated_at}`,
    opened: "opened",
    closed: `closed:${pull.closed_at}`,
    merged: `merged:${pull.merge_commit_sha ?? pull.merged_at}`,
    pushed: `pushed:${pull.head.sha}`,
  })[kind] ?? `${kind}:${pull.updated_at}`;

const pullAuthor = (pull: Pull) =>
  pull.user == null ? undefined : actorKey(pull.user);

const pullFields = (
  repo: string,
  repositoryId: number | undefined,
  pull: Pull
) => ({
  "data.repo": repo,
  "data.repositoryId":
    repositoryId === undefined ? undefined : String(repositoryId),
  "data.number": pull.number,
  "data.state": pull.merged === true ? "merged" : pull.state,
  "data.headRef": pull.head.ref,
  "data.headSha": pull.head.sha,
  "data.base": pull.base.ref,
  "data.mergeCommitSha": pull.merge_commit_sha,
  "data.author": pull.user?.login,
  "data.pullAuthor": pullAuthor(pull),
  "data.draft": pull.draft,
  "data.commits": pull.commits,
  "data.changedFiles": pull.changed_files,
  "data.additions": pull.additions,
  "data.deletions": pull.deletions,
  "data.createdAt": pull.created_at,
});

const containedIn = (
  payload: typeof PullRequestPayload.Type,
  containedPulls: ContainedPulls
) => {
  const { pull_request: pull, installation, repository } = payload;
  const merged = Option.contains(
    pullKind(payload.action, pull.merged),
    "merged"
  );
  return merged && pull.merged_at && installation
    ? containedPulls({
        installationId: installation.id,
        mergedAt: pull.merged_at,
        number: pull.number,
        repo: repository.full_name,
      })
    : Effect.succeed([]);
};

const pullDrafts = (
  payload: typeof PullRequestPayload.Type,
  contained: readonly number[]
) => {
  const { pull_request: pull, repository, sender } = payload;
  const kind = pullKind(payload.action, pull.merged);
  const repo = repository.full_name;
  const reviewer = Option.fromNullable(payload.requested_reviewer).pipe(
    Option.map(actorKey),
    Option.getOrUndefined
  );
  const requestee = reviewer ?? `team:${payload.requested_team?.slug}`;
  const merged = kind.pipe(
    Option.filter((value) => value === "merged"),
    Option.flatMap(() => Option.fromNullable(pull.merge_commit_sha))
  );
  return Option.match(kind, {
    onNone: () => [],
    onSome: (value) => [
      drafted(
        `pr:${repo}:${pull.number}:${keySuffix(value, pull, requestee)}`,
        {
          type: `github.pull_request.${value}`,
          subject: pullSubject(repo, pull.number),
          actor: actorKey(sender),
          url: pull.html_url,
          ...occurred(occurredAt(value, pull)),
          refs: [
            ...(pull.head.ref === repository.default_branch
              ? []
              : [
                  {
                    to: commitSubject(repo, pull.head.sha),
                    rel: "parent_of",
                  },
                ]),
            ...Option.match(merged, {
              onNone: () => [],
              onSome: (sha) => [
                { to: commitSubject(repo, sha), rel: "merged_as" },
              ],
            }),
            ...contained.map((number) => ({
              to: pullSubject(repo, number),
              rel: "ships",
            })),
          ],
          ...authored(
            sender,
            {
              owner: {
                ...pullFields(repo, repository.id, pull),
                "data.requestedReviewer": reviewer,
              },
              human: {
                title: clip(300)(pull.title),
                text: clip(65_536)(pull.body),
                "data.labels": pull.labels?.map(({ name: label }) => label),
                "data.requestedReviewers": pull.requested_reviewers?.map(
                  ({ login }) => login
                ),
              },
            },
            `${repo}#${pull.number}`
          ),
        }
      ),
    ],
  });
};

export const pullRequest: Mapper = ({ body, containedPulls }) =>
  Effect.flatMap(Schema.decodeUnknown(PullRequestPayload)(body), (payload) =>
    Effect.map(containedIn(payload, containedPulls), (contained) =>
      pullDrafts(payload, contained)
    )
  );

export const review: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(ReviewPayload)(body), (payload) => {
    const { pull_request: pull, repository, sender, review: found } = payload;
    const repo = repository.full_name;
    const kind = reviewKind(payload.action, found.state);
    const reviewer = Option.contains(kind, "changes_requested")
      ? (found.user ?? sender)
      : sender;
    return Option.match(kind, {
      onNone: () => [],
      onSome: (event) => [
        drafted(`review:${repo}:${pull.number}:${found.id}`, {
          type: `github.review.${event}`,
          subject: pullSubject(repo, pull.number),
          actor: actorKey(reviewer),
          ...(found.html_url === undefined ? {} : { url: found.html_url }),
          ...occurred(found.submitted_at),
          ...authored(
            reviewer,
            {
              owner: {
                "data.repo": repo,
                "data.repositoryId":
                  repository.id === undefined
                    ? undefined
                    : String(repository.id),
                "data.number": pull.number,
                "data.state": found.state.toLowerCase(),
                "data.commitSha": found.commit_id,
                "data.reviewId": found.id,
                "data.pullAuthor": pullAuthor(pull),
              },
              human: {
                title:
                  event === "changes_requested"
                    ? clip(300)(pull.title)
                    : undefined,
                text: clip(65_536)(found.body),
              },
            },
            `Review ${event} on ${repo}#${pull.number}`
          ),
        }),
      ],
    });
  });

import { githubEventOf, isOwn } from "@avazal/triggers/github/github-event";
import { Effect, Option, Schema } from "effect";
import { authored, clip } from "./authored";
import {
  actorKey,
  commitSubject,
  drafted,
  type Mapper,
  occurred,
  pullSubject,
} from "./drafted";
import { PullRequestPayload, ReviewPayload } from "./github-payloads";

const REOPENED_OR_EDITED = new Map([
  ["edited", "edited"],
  ["reopened", "reopened"],
]);

type Pull = typeof PullRequestPayload.Type.pull_request;

const occurredAt = (kind: string, pull: Pull) =>
  ({
    opened: pull.created_at,
    closed: pull.closed_at,
    merged: pull.merged_at,
  })[kind] ?? pull.updated_at;

const keySuffix = (kind: string, pull: Pull) =>
  ({
    opened: "opened",
    closed: `closed:${pull.closed_at}`,
    merged: `merged:${pull.merge_commit_sha ?? pull.merged_at}`,
    pushed: `pushed:${pull.head.sha}`,
  })[kind] ?? `${kind}:${pull.updated_at}`;

const pullFields = (repo: string, pull: Pull) => ({
  "data.repo": repo,
  "data.number": pull.number,
  "data.state": pull.merged === true ? "merged" : pull.state,
  "data.headRef": pull.head.ref,
  "data.headSha": pull.head.sha,
  "data.base": pull.base.ref,
  "data.mergeCommitSha": pull.merge_commit_sha,
  "data.author": pull.user?.login,
  "data.draft": pull.draft,
  "data.commits": pull.commits,
  "data.changedFiles": pull.changed_files,
  "data.additions": pull.additions,
  "data.deletions": pull.deletions,
});

export const pullRequest: Mapper = ({ body, name, origin }) =>
  Effect.map(Schema.decodeUnknown(PullRequestPayload)(body), (payload) => {
    const { pull_request: pull, repository, sender } = payload;
    const kind = githubEventOf(name, body, origin).pipe(
      Option.map(({ event }) => event),
      Option.orElse(() =>
        isOwn(origin, sender.login)
          ? Option.none()
          : Option.fromNullable(REOPENED_OR_EDITED.get(payload.action))
      )
    );
    const repo = repository.full_name;
    const merged = kind.pipe(
      Option.filter((value) => value === "merged"),
      Option.flatMap(() => Option.fromNullable(pull.merge_commit_sha))
    );
    return Option.match(kind, {
      onNone: () => [],
      onSome: (value) => [
        drafted(`pr:${repo}:${pull.number}:${keySuffix(value, pull)}`, {
          type: `github.pull_request.${value}`,
          subject: pullSubject(repo, pull.number),
          actor: actorKey(sender),
          url: pull.html_url,
          ...occurred(occurredAt(value, pull)),
          refs: Option.match(merged, {
            onNone: () => [],
            onSome: (sha) => [
              { to: commitSubject(repo, sha), rel: "merged_as" },
            ],
          }),
          ...authored(
            sender,
            {
              owner: pullFields(repo, pull),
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
        }),
      ],
    });
  });

export const review: Mapper = ({ body, name, origin }) =>
  Effect.map(Schema.decodeUnknown(ReviewPayload)(body), (payload) => {
    const { pull_request: pull, repository, sender, review: found } = payload;
    const repo = repository.full_name;
    return Option.match(githubEventOf(name, body, origin), {
      onNone: () => [],
      onSome: ({ event }) => [
        drafted(`review:${repo}:${pull.number}:${found.id}`, {
          type: `github.review.${event}`,
          subject: pullSubject(repo, pull.number),
          actor: actorKey(sender),
          ...(found.html_url === undefined ? {} : { url: found.html_url }),
          ...occurred(found.submitted_at),
          ...authored(
            sender,
            {
              owner: {
                "data.repo": repo,
                "data.number": pull.number,
                "data.state": found.state.toLowerCase(),
                "data.commitSha": found.commit_id,
                "data.reviewId": found.id,
              },
              human: { text: clip(65_536)(found.body) },
            },
            `Review ${event} on ${repo}#${pull.number}`
          ),
        }),
      ],
    });
  });

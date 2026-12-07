import { Effect, Option, Schema } from "effect";
import { authored, clip } from "./authored";
import {
  actorKey,
  drafted,
  issueSubject,
  type Mapper,
  occurred,
  pullSubject,
} from "./drafted";
import { CommentPayload, IssuePayload } from "./github-payloads";
import { commentCreated, issueKind } from "./kinds";

export const issue: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(IssuePayload)(body), (payload) => {
    const { issue: found, repository, sender } = payload;
    const repo = repository.full_name;
    return Option.match(issueKind(payload.action), {
      onNone: () => [],
      onSome: (event) => [
        drafted(
          `issue:${repo}:${found.number}:${event === "opened" ? event : `${event}:${found.updated_at}`}`,
          {
            type: `github.issue.${event}`,
            subject: issueSubject(repo, found.number),
            actor: actorKey(sender),
            url: found.html_url,
            ...occurred(
              event === "opened" ? found.created_at : found.updated_at
            ),
            ...authored(
              sender,
              {
                owner: {
                  "data.repo": repo,
                  "data.number": found.number,
                  "data.state": found.state,
                  "data.stateReason": found.state_reason,
                  "data.author": found.user?.login,
                  "data.createdAt": found.created_at,
                },
                human: {
                  title: clip(300)(found.title),
                  text: clip(65_536)(found.body),
                  "data.labels": found.labels?.map(({ name: label }) => label),
                },
              },
              `${repo}#${found.number}`
            ),
          }
        ),
      ],
    });
  });

export const comment: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(CommentPayload)(body), (payload) => {
    const { comment: found, issue: parent, repository, sender } = payload;
    const repo = repository.full_name;
    return Option.match(Option.liftPredicate(payload.action, commentCreated), {
      onNone: () => [],
      onSome: () => [
        drafted(`comment:${repo}:${found.id}`, {
          type: "github.comment.created",
          subject:
            parent.pull_request === undefined
              ? issueSubject(repo, parent.number)
              : pullSubject(repo, parent.number),
          actor: actorKey(sender),
          ...(found.html_url === undefined ? {} : { url: found.html_url }),
          ...occurred(found.created_at),
          ...authored(
            sender,
            {
              owner: {
                "data.repo": repo,
                "data.number": parent.number,
                "data.commentId": found.id,
              },
              human: { text: clip(65_536)(found.body) },
            },
            `Comment on ${repo}#${parent.number}`
          ),
        }),
      ],
    });
  });

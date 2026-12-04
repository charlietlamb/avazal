import { isOwn } from "@avazal/triggers/github/github-event";
import { Effect, Schema } from "effect";
import { authored, clip } from "./authored";
import {
  actorKey,
  commitSubject,
  drafted,
  firstLine,
  type Mapper,
  occurred,
} from "./drafted";
import { PushPayload } from "./github-payloads";

const BRANCH_PREFIX = "refs/heads/";
const MAX_FILES = 200;

type Commit = (typeof PushPayload.Type)["commits"][number];

const files = (commit: Commit) => ({
  "data.added": commit.added?.slice(0, MAX_FILES),
  "data.modified": commit.modified?.slice(0, MAX_FILES),
  "data.removed": commit.removed?.slice(0, MAX_FILES),
});

export const push: Mapper = ({ body, origin }) =>
  Effect.map(Schema.decodeUnknown(PushPayload)(body), (payload) => {
    const { commits, ref, repository, sender } = payload;
    if (
      payload.deleted === true ||
      !ref.startsWith(BRANCH_PREFIX) ||
      isOwn(origin, sender.login)
    ) {
      return [];
    }
    const repo = repository.full_name;
    const branch = ref.slice(BRANCH_PREFIX.length);
    return commits.map((commit) =>
      drafted(`commit:${repo}:${branch}:${commit.id}`, {
        type: "github.commit.pushed",
        subject: commitSubject(repo, commit.id),
        actor: actorKey(sender),
        ...(commit.url === undefined ? {} : { url: commit.url }),
        ...occurred(commit.timestamp),
        ...authored(
          sender,
          {
            owner: {
              "data.repo": repo,
              "data.sha": commit.id,
              "data.branch": branch,
              "data.author": commit.author.username ?? commit.author.name,
              ...files(commit),
            },
            human: {
              title: clip(300)(firstLine(commit.message)),
              text: clip(65_536)(commit.message),
            },
          },
          commit.id
        ),
      })
    );
  });

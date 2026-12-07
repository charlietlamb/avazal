import { createHash } from "node:crypto";
import { Effect, Option, Schema } from "effect";
import { MAX_OUTPUTS } from "../source-adapter";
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
const MAX_KEY_BRANCH = 80;
const HASH_CHARS = 32;

const keyBranchOf = (branch: string) =>
  branch.length <= MAX_KEY_BRANCH
    ? branch
    : `${branch.slice(0, MAX_KEY_BRANCH - HASH_CHARS - 1)}~${createHash(
        "sha256"
      )
        .update(branch)
        .digest("hex")
        .slice(0, HASH_CHARS)}`;

type Commit = (typeof PushPayload.Type)["commits"][number];

const files = (commit: Commit) => ({
  "data.added": commit.added?.slice(0, MAX_FILES),
  "data.modified": commit.modified?.slice(0, MAX_FILES),
  "data.removed": commit.removed?.slice(0, MAX_FILES),
});

const decodePushShape = Schema.decodeUnknownOption(
  Schema.Struct({
    ref: Schema.String,
    deleted: Schema.optional(Schema.Boolean),
    commits: Schema.Array(Schema.Unknown),
  })
);

export const isEmptyPush = (body: unknown) =>
  Option.exists(
    decodePushShape(body),
    ({ ref, deleted, commits }) =>
      deleted === true || !ref.startsWith(BRANCH_PREFIX) || commits.length === 0
  );

export const push: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(PushPayload)(body), (payload) => {
    const { commits, ref, repository, sender } = payload;
    if (payload.deleted === true || !ref.startsWith(BRANCH_PREFIX)) {
      return [];
    }
    const repo = repository.full_name;
    const branch = ref.slice(BRANCH_PREFIX.length);
    const keyBranch = keyBranchOf(branch);
    const merged =
      branch === repository.default_branch ? payload.after : undefined;
    return commits.slice(0, MAX_OUTPUTS).map((commit) =>
      drafted(`commit:${repo}:${keyBranch}:${commit.id}`, {
        type: "github.commit.pushed",
        subject: commitSubject(repo, commit.id),
        actor: actorKey(sender),
        refs:
          merged === undefined || merged === commit.id
            ? []
            : [{ to: commitSubject(repo, merged), rel: "child_of" }],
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

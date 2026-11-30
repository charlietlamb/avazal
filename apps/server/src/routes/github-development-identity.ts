import { Schema } from "effect";

const repositoryPart = /^[A-Za-z0-9_.-]+$/;
const pullNumber = /^[1-9]\d*$/;
const invalidBranch = /[\s~^:?*[\\]|\.\.|@\{|\/\//;
const normalizedPath = /\\|\/(?:\.|%2e){1,2}(?:\/|$)/i;
const numericId = Schema.Positive.pipe(Schema.int());
const repositoryName = Schema.String.pipe(Schema.pattern(repositoryPart));
const repository = Schema.Struct({
  id: numericId,
  name: repositoryName,
  owner: Schema.Struct({ login: repositoryName }),
});

export const GithubPull = Schema.Struct({
  id: numericId,
  number: numericId,
  state: Schema.Literal("open", "closed"),
  title: Schema.optional(Schema.String),
  body: Schema.optional(Schema.NullOr(Schema.String)),
  created_at: Schema.optional(Schema.String),
  merged: Schema.optional(Schema.Boolean),
  merged_at: Schema.NullOr(Schema.String),
  merge_commit_sha: Schema.NullOr(Schema.String),
  head: Schema.Struct({
    ref: Schema.String,
    sha: Schema.String,
    repo: Schema.NullOr(repository),
  }),
  base: Schema.Struct({ ref: Schema.String, repo: repository }),
});
export type GithubPull = typeof GithubPull.Type;

export const GithubRepository = repository;

export const branchPath = (branch: string) =>
  branch.split("/").map(encodeURIComponent).join("/");

export const githubBranchUrl = (repository: string, branch: string) =>
  `https://github.com/${repository}/tree/${branchPath(branch)}`;

export const githubPullUrl = (repository: string, number: number) =>
  `https://github.com/${repository}/pull/${number}`;

export type DevelopmentIdentity =
  | {
      readonly kind: "branch";
      readonly owner: string;
      readonly repo: string;
      readonly branch: string;
    }
  | {
      readonly kind: "pull";
      readonly owner: string;
      readonly repo: string;
      readonly number: number;
    };

const branchFrom = (segments: readonly string[]) => {
  try {
    const branch = decodeURIComponent(segments.join("/"));
    if (
      !branch ||
      branch === "@" ||
      branch.startsWith("-") ||
      invalidBranch.test(branch) ||
      [...branch].some(
        (character) =>
          character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127
      ) ||
      branch.endsWith(".") ||
      branch
        .split("/")
        .some((part) => !part || part.startsWith(".") || part.endsWith(".lock"))
    ) {
      return null;
    }
    return branch;
  } catch {
    return null;
  }
};

export const githubDevelopmentIdentity = (
  input: string
): DevelopmentIdentity | null => {
  const value = input.trim();
  if (!URL.canParse(value) || normalizedPath.test(value)) {
    return null;
  }
  const url = new URL(value);
  if (
    url.origin !== "https://github.com" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return null;
  }
  const [, owner, repo, kind, ...artifact] = url.pathname.split("/");
  if (
    !(owner && repo && repositoryPart.test(owner) && repositoryPart.test(repo))
  ) {
    return null;
  }
  if (
    kind === "pull" &&
    artifact.length === 1 &&
    pullNumber.test(artifact[0] ?? "")
  ) {
    const number = Number(artifact[0]);
    return Number.isSafeInteger(number)
      ? { kind: "pull", owner, repo, number }
      : null;
  }
  if (kind === "tree") {
    const branch = branchFrom(artifact);
    return branch === null ? null : { kind: "branch", owner, repo, branch };
  }
  return null;
};

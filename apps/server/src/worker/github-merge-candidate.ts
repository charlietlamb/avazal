import { Option, Schema } from "effect";

const GithubId = Schema.Positive.pipe(
  Schema.int(),
  Schema.lessThanOrEqualTo(Number.MAX_SAFE_INTEGER)
);

const MergedPull = Schema.Struct({
  id: GithubId,
  number: GithubId,
  state: Schema.Literal("closed"),
  merged: Schema.Literal(true),
  merged_at: Schema.DateFromString,
  merge_commit_sha: Schema.String.pipe(Schema.pattern(/^[0-9a-f]{40}$/)),
  base: Schema.Struct({
    ref: Schema.NonEmptyString,
    repo: Schema.Struct({ id: GithubId }),
  }),
});

export const decodeMergedPull = Schema.decodeUnknownOption(MergedPull);
export type MergedPull = typeof MergedPull.Type;

const decodeClose = Schema.decodeUnknownOption(
  Schema.Struct({
    action: Schema.Literal("closed"),
    pullRequest: MergedPull,
  })
);

export const githubMergeCandidate = (facts: unknown) =>
  Option.map(decodeClose(facts), ({ pullRequest }) => pullRequest);

import { Predicate, Schema } from "effect";
import { ANY, Selection, selectsOnly } from "./selection";

export const GithubRepositoryId = Schema.String.pipe(
  Schema.pattern(/^\d{1,20}$/),
  Schema.brand("GithubRepositoryId")
);
export type GithubRepositoryId = typeof GithubRepositoryId.Type;

export const BranchName = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(255)
);

export const PullRequestEvent = Schema.Literal(
  "opened",
  "reopened",
  "drafted",
  "pushed",
  "ready",
  "review_requested",
  "approved",
  "changes_requested",
  "commented",
  "merged",
  "closed"
);
export type PullRequestEvent = typeof PullRequestEvent.Type;

export const IssueEvent = Schema.Literal(
  "opened",
  "commented",
  "labeled",
  "assigned",
  "closed",
  "reopened"
);
export type IssueEvent = typeof IssueEvent.Type;

export const GithubFamily = Schema.Literal("pullRequests", "issues");
export type GithubFamily = typeof GithubFamily.Type;

export const GithubFields = Schema.Struct({
  pullRequests: Schema.optional(Selection(PullRequestEvent)),
  issues: Schema.optional(Selection(IssueEvent)),
  repositories: Selection(GithubRepositoryId),
  branches: Selection(BranchName),
  bots: Schema.optional(Schema.Boolean),
});

export const GithubWhen = Schema.TaggedStruct(
  "Github",
  GithubFields.fields
).pipe(
  Schema.filter(
    ({ pullRequests, issues }) =>
      [pullRequests, issues].some(Predicate.isNotUndefined) ||
      "Pick a GitHub event."
  )
);
export type GithubWhen = typeof GithubWhen.Type;

export const filtersBranchlessEvents = ({
  branches,
  issues,
  pullRequests,
}: GithubWhen) =>
  branches._tag === "Only" &&
  (issues !== undefined ||
    (pullRequests !== undefined && selectsOnly(pullRequests, "commented")));

export const NEW_GITHUB: GithubWhen = {
  _tag: "Github",
  pullRequests: ANY,
  repositories: ANY,
  branches: ANY,
};

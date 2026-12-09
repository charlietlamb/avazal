import { Option, Schema } from "effect";
import { DEFAULT_BRANCH, type GithubScope } from "../../schema/github-scope";
import {
  commentCreated,
  issueKind,
  pullKind,
  pullScopeKind,
  reviewKind,
} from "./kinds";

const BRANCH_PREFIX = "refs/heads/";

const Conclusion = Schema.Struct({
  conclusion: Schema.optional(Schema.NullOr(Schema.String)),
});

const Shape = Schema.parseJson(
  Schema.Struct({
    action: Schema.optional(Schema.String),
    ref: Schema.optional(Schema.String),
    repository: Schema.optional(
      Schema.Struct({ default_branch: Schema.optional(Schema.String) })
    ),
    pull_request: Schema.optional(
      Schema.Struct({ merged: Schema.optional(Schema.NullOr(Schema.Boolean)) })
    ),
    review: Schema.optional(Schema.Struct({ state: Schema.String })),
    check_suite: Schema.optional(Conclusion),
    check_run: Schema.optional(Conclusion),
    deployment_status: Schema.optional(Schema.Struct({ state: Schema.String })),
  })
);
type Shape = typeof Shape.Type;

const decodeShape = Schema.decodeUnknownOption(Shape);

const CHECK_GROUPS = new Map([
  ["success", "passed"],
  ["neutral", "passed"],
  ["skipped", "passed"],
  ["cancelled", "cancelled"],
  ["stale", "cancelled"],
]);

const DEPLOYMENT_GROUPS = new Map([
  ["success", "succeeded"],
  ["failure", "failed"],
  ["error", "failed"],
]);

const allows = (
  family: { readonly enabled: boolean; readonly actions: readonly string[] },
  action: Option.Option<string>
) =>
  family.enabled &&
  Option.exists(action, (kind) => family.actions.includes(kind));

const globOf = (pattern: string) =>
  new RegExp(
    `^${pattern
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\/]/g, "\\$&"))
      .join(".*")}$`
  );

export const branchMatches = (
  branches: readonly string[],
  branch: string,
  defaultBranch: string | undefined
) =>
  branches.some((pattern) =>
    pattern === DEFAULT_BRANCH
      ? branch === defaultBranch
      : globOf(pattern).test(branch)
  );

const pushAllowed = ({ pushes }: GithubScope, payload: Shape) => {
  const ref = payload.ref ?? "";
  return (
    pushes.enabled &&
    ref.startsWith(BRANCH_PREFIX) &&
    branchMatches(
      pushes.branches,
      ref.slice(BRANCH_PREFIX.length),
      payload.repository?.default_branch
    )
  );
};

const checkGroup = (conclusion: string | null | undefined) =>
  conclusion ? (CHECK_GROUPS.get(conclusion) ?? "failed") : undefined;

const deploymentGroup = (state: string) =>
  DEPLOYMENT_GROUPS.get(state) ?? "progress";

const allowed = (scope: GithubScope, event: string, payload: Shape) => {
  const action = payload.action ?? "";
  switch (event) {
    case "pull_request":
      return allows(
        scope.pulls,
        Option.map(
          pullKind(action, payload.pull_request?.merged ?? undefined),
          pullScopeKind
        )
      );
    case "pull_request_review":
      return allows(
        scope.reviews,
        reviewKind(action, payload.review?.state ?? "")
      );
    case "push":
      return pushAllowed(scope, payload);
    case "check_suite":
    case "check_run":
      return allows(
        scope.checks,
        Option.fromNullable(
          checkGroup((payload.check_suite ?? payload.check_run)?.conclusion)
        )
      );
    case "deployment":
      return allows(scope.deployments, Option.some("created"));
    case "deployment_status":
      return allows(
        scope.deployments,
        Option.map(
          Option.fromNullable(payload.deployment_status?.state),
          deploymentGroup
        )
      );
    case "issues":
      return allows(scope.issues, issueKind(action));
    case "issue_comment":
      return allows(
        scope.issues,
        Option.as(Option.liftPredicate(action, commentCreated), "commented")
      );
    default:
      return true;
  }
};

export const inGithubScope = (
  scope: GithubScope,
  event: string,
  body: string
) =>
  Option.match(decodeShape(body), {
    onNone: () => true,
    onSome: (payload) => allowed(scope, event, payload),
  });

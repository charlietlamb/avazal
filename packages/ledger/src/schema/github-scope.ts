import { Option, Schema } from "effect";

export const DEFAULT_BRANCH = ":default";

export const GITHUB_FAMILY_ACTIONS = {
  pulls: [
    "opened",
    "pushed",
    "ready",
    "review_requested",
    "merged",
    "closed",
    "reopened",
    "edited",
  ],
  reviews: ["approved", "changes_requested", "commented"],
  checks: ["failed", "cancelled", "passed"],
  deployments: ["created", "succeeded", "failed", "progress"],
  issues: ["opened", "closed", "reopened", "labeled", "assigned", "commented"],
} as const;

export type GithubActionFamily = keyof typeof GITHUB_FAMILY_ACTIONS;

const familyOf = <const A extends readonly [string, ...string[]]>(actions: A) =>
  Schema.Struct({
    enabled: Schema.Boolean,
    actions: Schema.Array(Schema.Literal(...actions)).pipe(
      Schema.maxItems(actions.length)
    ),
  });

const BranchPattern = Schema.String.pipe(
  Schema.minLength(1),
  Schema.maxLength(100),
  Schema.pattern(/^[^\s~^:?[\\]+$|^:default$/)
);

export const GithubScope = Schema.Struct({
  recordNew: Schema.Boolean,
  pulls: familyOf(GITHUB_FAMILY_ACTIONS.pulls),
  reviews: familyOf(GITHUB_FAMILY_ACTIONS.reviews),
  pushes: Schema.Struct({
    enabled: Schema.Boolean,
    branches: Schema.Array(BranchPattern).pipe(Schema.maxItems(20)),
  }),
  checks: familyOf(GITHUB_FAMILY_ACTIONS.checks),
  deployments: familyOf(GITHUB_FAMILY_ACTIONS.deployments),
  issues: familyOf(GITHUB_FAMILY_ACTIONS.issues),
});
export type GithubScope = typeof GithubScope.Type;

const everything = <F extends GithubActionFamily>(family: F) => ({
  enabled: true,
  actions: GITHUB_FAMILY_ACTIONS[family],
});

export const DEFAULT_GITHUB_SCOPE: GithubScope = {
  recordNew: true,
  pulls: everything("pulls"),
  reviews: everything("reviews"),
  pushes: { enabled: true, branches: [DEFAULT_BRANCH] },
  checks: everything("checks"),
  deployments: everything("deployments"),
  issues: everything("issues"),
};

export const githubScopeOf = (stored: unknown): GithubScope =>
  Option.getOrElse(
    Schema.decodeUnknownOption(GithubScope)(stored),
    () => DEFAULT_GITHUB_SCOPE
  );

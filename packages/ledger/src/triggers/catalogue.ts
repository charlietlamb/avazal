import {
  DEPLOYMENT_WORDS,
  PULL_REQUEST_WORDS,
} from "@avazal/triggers/schema/event-words";
import {
  DeploymentEvent,
  IssueEvent,
  type LedgerGithubWhen,
  PullRequestEvent,
} from "@avazal/triggers/schema/github-when";
import type { Selection } from "@avazal/triggers/schema/selection";

type Condition = "repositories" | "branches" | "chain" | "bots";

type Family = "deployments" | "pullRequests";

interface CatalogueEntry {
  readonly conditions: readonly Condition[];
  readonly family: Family;
  readonly label: string;
  readonly pick: string;
  readonly ready: boolean;
  readonly types: readonly string[];
  readonly value: string;
}

const DEPLOY_CONDITIONS: readonly Condition[] = [
  "repositories",
  "branches",
  "chain",
];

const entry = (
  family: Family,
  value: string,
  label: string,
  types: readonly string[],
  ready: boolean
): CatalogueEntry => ({
  family,
  value,
  pick: `${family}.${value}`,
  label,
  types,
  conditions: DEPLOY_CONDITIONS,
  ready,
});

const CATALOGUE: readonly CatalogueEntry[] = [
  entry(
    "deployments",
    "production",
    DEPLOYMENT_WORDS.production.label,
    ["github.deployment.success"],
    true
  ),
  entry(
    "deployments",
    "preview",
    DEPLOYMENT_WORDS.preview.label,
    ["github.preview.success"],
    true
  ),
  entry(
    "pullRequests",
    "merged",
    PULL_REQUEST_WORDS.merged.label,
    ["github.pull_request.merged"],
    false
  ),
  entry(
    "pullRequests",
    "opened",
    PULL_REQUEST_WORDS.opened.label,
    ["github.pull_request.opened"],
    false
  ),
];

const ALL = {
  deployments: DeploymentEvent.literals,
  pullRequests: PullRequestEvent.literals,
  issues: IssueEvent.literals,
} as const;

const NOUNS: Readonly<Record<keyof typeof ALL, string>> = {
  deployments: "Deploy",
  pullRequests: "Pull request",
  issues: "Issue",
};

const valuesOf = (
  selection: Selection<string> | undefined,
  all: readonly string[]
) => {
  if (selection === undefined) {
    return [];
  }
  return selection._tag === "Any" ? all : selection.values;
};

const FAMILIES = Object.keys(ALL) as readonly (keyof typeof ALL)[];

const familyPicks = (source: LedgerGithubWhen) =>
  FAMILIES.flatMap((family) =>
    valuesOf(source[family], ALL[family]).map((value) => ({
      family,
      pick: `${family}.${value}`,
    }))
  );

const picksOf = (source: LedgerGithubWhen): readonly string[] =>
  familyPicks(source).map(({ pick }) => pick);

const entryOf = (pick: string) =>
  CATALOGUE.find((candidate) => candidate.pick === pick);

export const typesOf = (source: LedgerGithubWhen) => [
  ...new Set(picksOf(source).flatMap((pick) => entryOf(pick)?.types ?? [])),
];

export const typesOfWhen = (when: {
  readonly sources: readonly LedgerGithubWhen[];
}) => [...new Set(when.sources.flatMap(typesOf))];

export const pickFor = (source: LedgerGithubWhen, type: string) =>
  picksOf(source).find((pick) => entryOf(pick)?.types.includes(type));

const NAMES: Readonly<Record<Condition, string>> = {
  repositories: "a repository",
  branches: "a branch",
  chain: "chain labels",
  bots: "bot senders",
};

const usedConditions = (source: LedgerGithubWhen): readonly Condition[] =>
  [
    source.repositories._tag === "Only" && ("repositories" as const),
    source.branches._tag === "Only" && ("branches" as const),
    source.chain?.linearLabels._tag === "Only" && ("chain" as const),
    source.bots === true && ("bots" as const),
  ].filter((condition) => condition !== false);

export const unsupported = (source: LedgerGithubWhen): readonly string[] => {
  const used = usedConditions(source);
  const problems = familyPicks(source).flatMap(({ family, pick }) => {
    const found = entryOf(pick);
    if (!found?.ready) {
      return [`${NOUNS[family]} events aren't available in the Ledger yet.`];
    }
    return used
      .filter((condition) => !found.conditions.includes(condition))
      .map(
        (condition) => `${found.label} can't filter on ${NAMES[condition]}.`
      );
  });
  return [...new Set(problems)];
};

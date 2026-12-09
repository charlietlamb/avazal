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
import {
  type LedgerTriggerDraft,
  type LedgerTriggerSource,
  SlackMessageEvent,
  type TriggerEvent,
} from "../schema/trigger";

type Condition = TriggerEvent["conditions"][number];

const GITHUB_CONDITIONS = ["repositories", "branches", "chain"] as const;

const github = (
  family: "deployments" | "pullRequests",
  value: string,
  label: string,
  type: string
) =>
  ({
    provider: "github",
    family,
    value,
    pick: `${family}.${value}`,
    label,
    types: [type],
    conditions: GITHUB_CONDITIONS,
    ready: true,
  }) as const satisfies TriggerEvent;

const slack = (value: string, label: string) =>
  ({
    provider: "slack",
    family: "messages",
    value,
    pick: `messages.${value}`,
    label,
    types: ["slack.message.posted"],
    conditions: ["where"],
    ready: false,
  }) as const satisfies TriggerEvent;

const GITHUB_EVENTS = [
  github(
    "deployments",
    "production",
    DEPLOYMENT_WORDS.production.label,
    "github.deployment.success"
  ),
  github(
    "deployments",
    "preview",
    DEPLOYMENT_WORDS.preview.label,
    "github.preview.success"
  ),
  github(
    "pullRequests",
    "merged",
    PULL_REQUEST_WORDS.merged.label,
    "github.pull_request.merged"
  ),
  github(
    "pullRequests",
    "opened",
    PULL_REQUEST_WORDS.opened.label,
    "github.pull_request.opened"
  ),
];

export const CATALOGUE = GITHUB_EVENTS.map((event) => ({
  ...event,
  ready: event.family === "deployments" && event.ready,
}));

export const GMAIL_RECEIVED_PICK = "gmail.received";
export const GMAIL_RECEIVED_TYPE = "gmail.message.received";

const EVENTS: readonly TriggerEvent[] = [
  ...GITHUB_EVENTS,
  slack("message", "Slack message posted"),
  slack("reply", "Slack thread reply posted"),
];

export const triggerEvents = (eventTriggers = false) =>
  EVENTS.map((event) =>
    event.provider === "slack" ? { ...event, ready: eventTriggers } : event
  );

export const eventFor = (pick: string) =>
  EVENTS.find((candidate) => candidate.pick === pick);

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

const picksOf = (source: LedgerTriggerSource): readonly string[] => {
  switch (source._tag) {
    case "Github":
      return familyPicks(source).map(({ pick }) => pick);
    case "GmailReceived":
      return [GMAIL_RECEIVED_PICK];
    case "Message":
      return SlackMessageEvent.literals.map((value) => `messages.${value}`);
    default:
      return [];
  }
};

export const typesOf = (source: LedgerTriggerSource) =>
  source._tag === "GmailReceived"
    ? [GMAIL_RECEIVED_TYPE]
    : [
        ...new Set(
          picksOf(source).flatMap((pick) => eventFor(pick)?.types ?? [])
        ),
      ];

export const usesEventMatcher = ({
  condition,
  scope,
  when,
}: {
  readonly condition?: LedgerTriggerDraft["condition"];
  readonly scope?: LedgerTriggerDraft["scope"];
  readonly when: { readonly sources: readonly LedgerTriggerSource[] };
}) =>
  condition !== undefined ||
  scope === "organization" ||
  when.sources.some(
    ({ _tag }) => _tag === "Message" || _tag === "GmailReceived"
  );

export const typesOfWhen = (when: {
  readonly sources: readonly LedgerTriggerSource[];
}) => [...new Set(when.sources.flatMap(typesOf))];

export const pickFor = (
  source: LedgerTriggerSource,
  type: string,
  value?: string
) =>
  picksOf(source).find((pick) => {
    const event = eventFor(pick);
    return (
      event?.types.includes(type) &&
      (value === undefined || event.value === value)
    );
  });

const NAMES: Readonly<Record<Condition, string>> = {
  repositories: "a repository",
  branches: "a branch",
  chain: "chain labels",
  bots: "bot senders",
  where: "Slack channels",
};

const usedConditions = (source: LedgerGithubWhen): readonly Condition[] =>
  [
    source.repositories._tag === "Only" && ("repositories" as const),
    source.branches._tag === "Only" && ("branches" as const),
    source.chain?.linearLabels._tag === "Only" && ("chain" as const),
    source.bots === true && ("bots" as const),
  ].filter((condition) => condition !== false);

export const unsupported = (
  source: LedgerTriggerSource,
  eventTriggers = false
): readonly string[] => {
  if (source._tag === "GmailReceived") {
    return eventTriggers ? [] : ["Gmail triggers aren't available yet."];
  }
  if (source._tag === "Message") {
    return eventTriggers &&
      picksOf(source).every((pick) => eventFor(pick) !== undefined)
      ? []
      : ["Slack message events aren't available in the Ledger yet."];
  }
  const used = usedConditions(source);
  const problems = familyPicks(source).flatMap(({ family, pick }) => {
    const found = eventFor(pick);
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

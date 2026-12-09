import { SLACK_EVENT_WORDS } from "@avazal/schema/ambient/triggers/slack-event-words";
import type { MessageWhen } from "@avazal/schema/ambient/triggers/trigger";
import {
  DEPLOYMENT_WORDS,
  type EventWords,
  ISSUE_WORDS,
  PULL_REQUEST_WORDS,
  pickedShort,
} from "@avazal/triggers/schema/event-words";
import type {
  GithubRepositoryId,
  LedgerGithubWhen,
} from "@avazal/triggers/schema/github-when";
import { picked, type Selection } from "@avazal/triggers/schema/selection";
import { wallClock } from "@avazal/ui/lib/time/time-label";
import { NEW_INBOX_MAIL } from "@/triggers/gmail-trigger";
import { daysLabel } from "@/triggers/schedule-days";
import type { TriggerSource, WhenSources } from "@/triggers/trigger-model";
import { picksOf } from "@/triggers/when-values";

export interface WhenNames {
  readonly channel: (id: string) => string;
  readonly person: (value: string) => string;
  readonly repository: (id: GithubRepositoryId) => string;
}

const placeSummary = (names: readonly string[], noun: string) => {
  const [first] = names;
  if (names.length <= 1) {
    return first;
  }
  return `${names.length} ${noun}`;
};

const placed = (names: readonly string[], noun: string) => {
  const summary = placeSummary(names, noun);
  return summary === undefined ? "" : ` in ${summary}`;
};

const family = <A extends string>(
  selection: Selection<A> | undefined,
  words: Readonly<Record<A, EventWords>>,
  all: string,
  noun: string
) => {
  if (selection === undefined) {
    return [];
  }
  return selection._tag === "Any"
    ? [all]
    : [`${pickedShort(selection, words)} ${noun}`];
};

export const channelsOf = (message: MessageWhen, names: WhenNames) =>
  picksOf(message.conditions, "where").map((id) => `#${names.channel(id)}`);

export const ledgerChannelsSummary = (message: MessageWhen, names: WhenNames) =>
  placeSummary(channelsOf(message, names), "channels");

export const repositoriesOf = (
  repositories: Selection<GithubRepositoryId>,
  names: WhenNames
) => picked(repositories).map(names.repository);

const githubLabel = (source: LedgerGithubWhen, names: WhenNames) =>
  `${[
    ...family(source.pullRequests, PULL_REQUEST_WORDS, "Pull requests", "PRs"),
    ...family(source.issues, ISSUE_WORDS, "Issues", "issues"),
    ...family(source.deployments, DEPLOYMENT_WORDS, "Deploys", "deploys"),
  ].join(", ")}${placed(repositoriesOf(source.repositories, names), "repos")}`;

const sourceLabel = (source: TriggerSource, names: WhenNames) => {
  switch (source._tag) {
    case "GmailReceived":
      return NEW_INBOX_MAIL;
    case "Message":
      return `${
        source.events._tag === "Any"
          ? "Messages"
          : pickedShort(source.events, SLACK_EVENT_WORDS)
      }${placed(channelsOf(source, names), "channels")}`;
    case "Github":
      return githubLabel(source, names);
    case "Schedule":
      return `${daysLabel(source.days)} at ${wallClock(source.at)}`;
    default:
      return source satisfies never;
  }
};

export const whenLabel = (when: WhenSources, names: WhenNames) => {
  const [only] = when.sources;
  return when.sources.length === 1 && only !== undefined
    ? sourceLabel(only, names)
    : `${when.sources.length} triggers`;
};

export const ledgerWhenLabel = (when: WhenSources, names: WhenNames) => {
  const [source] = when.sources;
  return source?._tag === "Message"
    ? `Messages in ${ledgerChannelsSummary(source, names) ?? "any channel"}`
    : whenLabel(when, names);
};

export const eventsHint = <A extends string>(
  selection: Selection<A> | undefined,
  words: Readonly<Record<A, EventWords>>
) => {
  if (selection === undefined) {
    return "";
  }
  return selection._tag === "Any" ? "Any" : pickedShort(selection, words);
};

export const listHint = (names: readonly string[], none: string) =>
  names.length === 0 ? none : names.join(", ");

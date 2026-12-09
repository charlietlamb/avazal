import type { ConfirmedLink } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import {
  GITHUB_STATE,
  isGithubState,
} from "@/ledger/components/state-icon/github-state";
import {
  type WorkState,
  workStateOf,
} from "@/ledger/components/state-icon/work-state";
import {
  commitLink,
  failingChecks,
} from "@/ledger/features/chains/chain-link-code";
import {
  CHANNEL,
  COMMIT,
  dataOf,
  linkKeyOf,
  PULL_REQUEST,
  PUSHED,
  textOf,
} from "@/ledger/features/chains/chain-link-key";
import { pullRequestStatus } from "@/ledger/features/timeline/pull-request-history";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

export interface ChainLink {
  readonly confirmed?: readonly ConfirmedLink[];
  readonly detail?: string;
  readonly id: string;
  readonly kind: SourceKind | undefined;
  readonly label: string;
  readonly mono: boolean;
  readonly state?: WorkState;
  readonly url?: string;
}

const GITHUB_THREAD =
  /^github:(?:pr\/)?[^/]+\/([^/]+)\/(?:(?:pull|issues)\/)?(\d+)$/;
const LINEAR_ISSUE = /^linear:(.+)$/;

const lastState = (events: readonly EventView[]) =>
  events.map(workStateOf).findLast((state) => state !== undefined);

const threadState = (events: readonly EventView[]) => {
  const pull = events.findLast(({ type }) => type.startsWith(PULL_REQUEST));
  return pull
    ? (`pr-${pullRequestStatus(pull, events)}` as const)
    : lastState(events);
};

const threadLink = (label: string, events: readonly EventView[]) => {
  const state = threadState(events);
  return {
    label,
    mono: false,
    ...(state && isGithubState(state)
      ? { state, detail: GITHUB_STATE[state].label }
      : {}),
    ...failingChecks(events),
  };
};

const messages = (count: number) =>
  count === 1 ? "1 message" : `${count} messages`;

const fallbackLink = (events: readonly EventView[]) => {
  const last = events.at(-1);
  if (last && eventSource(last) === "capy") {
    return {
      label: "Session",
      detail: events.some((event) => event.type === "capy.session.finished")
        ? "Finished"
        : "Running",
      mono: false,
    };
  }
  return {
    label: textOf(last?.data?.project) ?? last?.title ?? "",
    detail: textOf(last?.data?.target),
    mono: false,
  };
};

const linkOf = (
  key: string,
  events: readonly EventView[]
): Omit<ChainLink, "id" | "kind" | "url"> => {
  if (key.startsWith(COMMIT)) {
    return commitLink(events);
  }
  if (key.startsWith(CHANNEL)) {
    return {
      label: `# ${key.slice(CHANNEL.length)}`,
      detail: messages(events.length),
      mono: false,
    };
  }
  const thread = GITHUB_THREAD.exec(key);
  if (thread) {
    return threadLink(`${thread[1]}#${thread[2]}`, events);
  }
  const issue = LINEAR_ISSUE.exec(key);
  if (issue) {
    return {
      label: issue[1] ?? key,
      detail: textOf(dataOf(events.toReversed(), "state")),
      state: lastState(events),
      mono: false,
    };
  }
  return fallbackLink(events);
};

const urlOf = (key: string, events: readonly EventView[]) =>
  (
    events.findLast((event) => event.subject === key && event.url) ??
    events.findLast((event) => event.type === PUSHED && event.url) ??
    events.findLast((event) => event.url)
  )?.url;

export const chainLinks = (items: readonly EventView[]): ChainLink[] =>
  [...Map.groupBy(items, linkKeyOf(items))].flatMap(([key, events]) => {
    const first = events[0];
    if (key === undefined || !first) {
      return [];
    }
    const url = urlOf(key, events);
    return [
      {
        id: key,
        kind: eventSource(first),
        ...linkOf(key, events),
        ...(url ? { url } : {}),
      },
    ];
  });

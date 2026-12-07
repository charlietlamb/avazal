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
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { channelOf } from "@/ledger/features/log/event-channel";
import {
  checkItems,
  outcomeCounts,
} from "@/ledger/features/timeline/check-list";
import {
  CHECK_STATE,
  checkedSha,
} from "@/ledger/features/timeline/check-outcome";
import { pullRequestStatus } from "@/ledger/features/timeline/pull-request-history";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

export interface ChainLink {
  readonly detail?: string;
  readonly id: string;
  readonly kind: SourceKind;
  readonly label: string;
  readonly mono: boolean;
  readonly state?: WorkState;
  readonly url?: string;
}

const GITHUB_THREAD =
  /^github:(?:pr\/)?[^/]+\/([^/]+)\/(?:(?:pull|issues)\/)?(\d+)$/;
const GITHUB_COMMIT = /^github:[^/]+\/[^/]+\/commit\/([0-9a-f]+)$/;
const LINEAR_ISSUE = /^linear:(.+)$/;

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

const lastState = (events: readonly EventView[]) =>
  events.map(workStateOf).findLast((state) => state !== undefined);

const threadState = (events: readonly EventView[]) => {
  const pull = events.findLast(({ type }) =>
    type.startsWith("github.pull_request.")
  );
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
  };
};

const messages = (count: number) =>
  count === 1 ? "1 message" : `${count} messages`;

const fallbackLink = (events: readonly EventView[]) => {
  const last = events.at(-1);
  const kind = last ? eventSource(last) : undefined;
  if (kind === "capy") {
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
  subject: string,
  events: readonly EventView[]
): Omit<ChainLink, "id" | "kind" | "url"> => {
  const last = events.at(-1);
  const thread = GITHUB_THREAD.exec(subject);
  if (thread) {
    return threadLink(`${thread[1]}#${thread[2]}`, events);
  }
  const commit = GITHUB_COMMIT.exec(subject);
  if (commit) {
    return {
      label: shortSha(commit[1]) ?? subject,
      detail: textOf(last?.data?.branch),
      mono: true,
    };
  }
  const issue = LINEAR_ISSUE.exec(subject);
  if (issue) {
    return {
      label: issue[1] ?? subject,
      detail: textOf(
        events.findLast((event) => event.data?.state)?.data?.state
      ),
      state: lastState(events),
      mono: false,
    };
  }
  return fallbackLink(events);
};

const checksLink = (sha: string, events: readonly EventView[]) => {
  const [worst] = outcomeCounts(
    checkItems(events).map(({ outcome }) => outcome)
  );
  return {
    label: sha,
    mono: true,
    ...(worst
      ? {
          state: CHECK_STATE[worst.outcome],
          detail: `${worst.count} ${worst.outcome}`,
        }
      : {}),
  };
};

const linkFor = (first: EventView, events: readonly EventView[]) => {
  const sha = checkedSha(first);
  if (sha !== undefined) {
    return checksLink(sha, events);
  }
  const channel = eventSource(first) === "slack" ? channelOf(first) : undefined;
  return channel === undefined
    ? linkOf(first.subject, events)
    : { label: `# ${channel}`, detail: messages(events.length), mono: false };
};

const groupKey = (event: EventView) => {
  const sha = checkedSha(event);
  if (sha !== undefined) {
    return `checks@${sha}`;
  }
  const channel = eventSource(event) === "slack" ? channelOf(event) : undefined;
  return channel === undefined ? event.subject : `slack#${channel}`;
};

export const chainLinks = (items: readonly EventView[]): ChainLink[] =>
  [...Map.groupBy(items, groupKey)].flatMap(([id, events]) => {
    const first = events[0];
    if (!first) {
      return [];
    }
    const url = events.findLast((event) => event.url)?.url;
    return [
      {
        id,
        kind: eventSource(first),
        ...linkFor(first, events),
        ...(url ? { url } : {}),
      },
    ];
  });

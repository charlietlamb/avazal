import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import {
  type WorkState,
  workStateOf,
} from "@/ledger/components/state-icon/work-state";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { channelOf } from "@/ledger/features/log/event-channel";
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

const THREAD_STATE: Readonly<Record<string, string>> = {
  opened: "Open",
  reopened: "Open",
  merged: "Merged",
  closed: "Closed",
};

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

const lastLifecycle = (events: readonly EventView[]) =>
  events
    .map((event) => THREAD_STATE[event.type.split(".").at(-1) ?? ""])
    .findLast((state) => state !== undefined);

const lastState = (events: readonly EventView[]) =>
  events.map(workStateOf).findLast((state) => state !== undefined);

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
    return {
      label: `${thread[1]}#${thread[2]}`,
      detail: lastLifecycle(events),
      state: lastState(events),
      mono: false,
    };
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

const groupKey = (event: EventView) => {
  const channel = eventSource(event) === "slack" ? channelOf(event) : undefined;
  return channel === undefined ? event.subject : `slack#${channel}`;
};

export const chainLinks = (items: readonly EventView[]): ChainLink[] =>
  [...Map.groupBy(items, groupKey)].flatMap(([id, events]) => {
    const first = events[0];
    if (!first) {
      return [];
    }
    const kind = eventSource(first);
    const channel = kind === "slack" ? channelOf(first) : undefined;
    const url = events.findLast((event) => event.url)?.url;
    const link =
      channel === undefined
        ? linkOf(first.subject, events)
        : {
            label: `# ${channel}`,
            detail: messages(events.length),
            mono: false,
          };
    return [{ id, kind, ...link, ...(url ? { url } : {}) }];
  });

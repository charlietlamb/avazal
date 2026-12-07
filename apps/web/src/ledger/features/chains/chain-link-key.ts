import type { EventView } from "@/ledger/api/contract/event";
import { isDeploy } from "@/ledger/features/chains/chain-deploy";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { channelOf } from "@/ledger/features/log/event-channel";
import { checkedSha, isCheck } from "@/ledger/features/timeline/check-outcome";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

export const PULL_REQUEST = "github.pull_request.";
export const PUSHED = "github.commit.pushed";
export const COMMIT = "commit@";
export const CHANNEL = "slack#";

export const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

export const dataOf = (events: readonly EventView[], field: string) =>
  events.find((event) => textOf(event.data?.[field]))?.data?.[field];

const onBranch = ({ data }: EventView, field: string) => {
  const repo = textOf(data?.repo);
  const branch = textOf(data?.[field]);
  return repo && branch ? `${repo}@${branch}` : undefined;
};

const pullKeys = (event: EventView) => [
  textOf(event.data?.headSha),
  textOf(event.data?.mergeCommitSha),
  onBranch(event, "headRef"),
];

const claimKeys = (event: EventView) => [
  textOf(event.data?.sha),
  onBranch(event, "branch"),
];

const ownersOf = (items: readonly EventView[]) =>
  new Map(
    items
      .filter(({ type }) => type.startsWith(PULL_REQUEST))
      .flatMap((event) =>
        pullKeys(event).flatMap((key) => (key ? [[key, event.subject]] : []))
      )
  );

const codeKey = (owners: ReadonlyMap<string, string>, event: EventView) => {
  const owner = claimKeys(event).find((key) => key && owners.has(key));
  return owner
    ? owners.get(owner)
    : `${COMMIT}${checkedSha(event) ?? shortSha(event.data?.sha)}`;
};

export const linkKeyOf = (items: readonly EventView[]) => {
  const owners = ownersOf(items);
  return (event: EventView) => {
    if (isDeploy(event)) {
      return;
    }
    if (isCheck(event) || event.type === PUSHED) {
      return codeKey(owners, event);
    }
    const channel =
      eventSource(event) === "slack" ? channelOf(event) : undefined;
    return channel === undefined ? event.subject : `${CHANNEL}${channel}`;
  };
};

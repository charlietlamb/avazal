import type { LogItem } from "@/ledger/features/log/group-events";
import { LogChainEventRow } from "@/ledger/features/log/log-chain-event-row";
import { LogChainHeader } from "@/ledger/features/log/log-chain-header";
import { LogDayHeader } from "@/ledger/features/log/log-day-header";
import { LogRow } from "@/ledger/features/log/log-row";
import type { useSourceOf } from "@/ledger/features/log/use-log-events";

export function LogListItem({
  chains,
  item,
  first,
  openId,
  onOpen,
  sourceOf,
}: {
  readonly chains: boolean;
  readonly first: boolean;
  readonly item: LogItem;
  readonly onOpen: (id: string | undefined) => void;
  readonly openId: string | undefined;
  readonly sourceOf: ReturnType<typeof useSourceOf>;
}) {
  if (item.kind === "day") {
    return (
      <div className={first ? undefined : "pt-2"}>
        <LogDayHeader label={item.label} />
      </div>
    );
  }
  if (item.kind === "chain") {
    return (
      <LogChainHeader chain={item.chain} count={item.count} first={first} />
    );
  }
  if (chains) {
    return (
      <LogChainEventRow
        event={item.event}
        onOpen={onOpen}
        selected={item.event.id === openId}
        source={sourceOf(item.event)}
      />
    );
  }
  return (
    <LogRow
      event={item.event}
      onOpen={onOpen}
      selected={item.event.id === openId}
      source={sourceOf(item.event)}
    />
  );
}

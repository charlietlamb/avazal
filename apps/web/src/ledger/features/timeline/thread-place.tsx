import type { EventView } from "@/ledger/api/contract/event";
import { channelOf, isEmail } from "@/ledger/features/log/event-channel";

const placeOf = (event: EventView) =>
  isEmail(event)
    ? { lead: "about", name: event.title }
    : { lead: "in", name: prefixedChannel(event) };

const prefixedChannel = (event: EventView) => {
  const channel = channelOf(event);
  return channel === undefined ? undefined : `# ${channel}`;
};

export function ThreadPlace({ event }: { readonly event: EventView }) {
  const { lead, name } = placeOf(event);
  return name === undefined ? null : (
    <>
      {lead} <span className="font-medium text-ink-body">{name}</span>
    </>
  );
}

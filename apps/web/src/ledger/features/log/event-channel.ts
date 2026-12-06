import type { EventView } from "@/ledger/api/contract/event";

export const channelOf = (event: Pick<EventView, "data">) => {
  const name = event.data?.channelName;
  return typeof name === "string" && name !== ""
    ? name
    : event.data?.channel?.toString();
};

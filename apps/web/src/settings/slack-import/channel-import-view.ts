import { pluralForm } from "@avazal/ui/lib/text/plural";
import type { ChannelRow } from "@/settings/slack-import/slack-import-rows";

export const CHANNEL_FILTERS = ["all", "on", "off", "external"] as const;

export type ChannelFilter = (typeof CHANNEL_FILTERS)[number];

export const CHANNEL_FILTER_LABELS: Record<ChannelFilter, string> = {
  all: "All",
  on: "On",
  off: "Off",
  external: "External",
};

const count = (messages: number) =>
  `${messages.toLocaleString()} ${pluralForm(messages, "message")}`;

export const channelDescription = (row: ChannelRow, on: boolean) => {
  const history = on
    ? {
        waiting: "Waiting to import",
        importing: `Importing… ${count(row.messages)}`,
        complete: `${count(row.messages)} imported`,
      }[row.history]
    : "History not imported";
  return [
    row.external ? "External" : null,
    row.joined ? null : "Not joined",
    history,
  ]
    .filter((part) => part !== null)
    .join(" · ");
};

export const emptyChannelsMessage = (
  rows: number,
  query: string,
  filter: ChannelFilter
) =>
  rows === 0 && query.trim() === "" && filter === "all"
    ? "No channels in this workspace yet."
    : "No channels match.";

export const channelMatches = (
  row: ChannelRow,
  on: boolean,
  filter: ChannelFilter,
  query: string
) =>
  row.title.toLowerCase().includes(query.trim().toLowerCase()) &&
  {
    all: true,
    on,
    off: !on,
    external: row.external,
  }[filter];

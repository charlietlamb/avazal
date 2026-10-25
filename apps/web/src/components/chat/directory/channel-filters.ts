import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import {
  byText,
  type FilterOption,
} from "@/components/chat/directory/filter-option";

export type Membership = "all" | "joined" | "other";
export type ChannelType = "any" | "public" | "private";
export type SharedFilter = "any" | "shared" | "internal";
export type ChannelSort = "most" | "fewest" | "az" | "za";

export interface ChannelFilter {
  readonly archived: boolean;
  readonly membership: Membership;
  readonly shared: SharedFilter;
  readonly sort: ChannelSort;
  readonly type: ChannelType;
}

export const NO_CHANNEL_FILTER: ChannelFilter = {
  archived: false,
  membership: "all",
  shared: "any",
  sort: "most",
  type: "any",
};

export const MEMBERSHIP_OPTIONS: readonly FilterOption<Membership>[] = [
  { value: "all", label: "All channels" },
  { value: "joined", label: "My channels" },
  { value: "other", label: "Other channels" },
];

export const CHANNEL_TYPE_OPTIONS: readonly FilterOption<ChannelType>[] = [
  { value: "any", label: "Any channel type" },
  { value: "public", label: "Public channels" },
  { value: "private", label: "Private channels" },
];

export const SHARED_OPTIONS: readonly FilterOption<SharedFilter>[] = [
  { value: "any", label: "Shared" },
  { value: "shared", label: "Shared only" },
  { value: "internal", label: "Not shared" },
];

export const CHANNEL_SORT_OPTIONS: readonly FilterOption<ChannelSort>[] = [
  { value: "most", label: "Most members" },
  { value: "fewest", label: "Fewest members" },
  { value: "az", label: "A to Z" },
  { value: "za", label: "Z to A" },
];

const MEMBERSHIP_MATCH: Readonly<
  Record<Membership, (channel: DirectoryChannel) => boolean>
> = {
  all: () => true,
  joined: (channel) => channel.joined,
  other: (channel) => !channel.joined,
};

const TYPE_MATCH: Readonly<
  Record<ChannelType, (channel: DirectoryChannel) => boolean>
> = {
  any: () => true,
  public: (channel) => channel.conversation.kind === "channel",
  private: (channel) => channel.conversation.kind === "private",
};

const SHARED_MATCH: Readonly<
  Record<SharedFilter, (channel: DirectoryChannel) => boolean>
> = {
  any: () => true,
  shared: (channel) => channel.conversation.shared !== "none",
  internal: (channel) => channel.conversation.shared === "none",
};

const nameOf = (channel: DirectoryChannel) => channel.conversation.name ?? "";

const SORTS: Readonly<
  Record<
    ChannelSort,
    (left: DirectoryChannel, right: DirectoryChannel) => number
  >
> = {
  most: (left, right) =>
    right.memberCount - left.memberCount || byText(nameOf(left), nameOf(right)),
  fewest: (left, right) =>
    left.memberCount - right.memberCount || byText(nameOf(left), nameOf(right)),
  az: (left, right) => byText(nameOf(left), nameOf(right)),
  za: (left, right) => byText(nameOf(right), nameOf(left)),
};

export const filterChannels = (
  channels: readonly DirectoryChannel[],
  filter: ChannelFilter
): readonly DirectoryChannel[] =>
  channels
    .filter((channel) => filter.archived || !channel.conversation.archived)
    .filter(MEMBERSHIP_MATCH[filter.membership])
    .filter(TYPE_MATCH[filter.type])
    .filter(SHARED_MATCH[filter.shared])
    .toSorted(SORTS[filter.sort]);

import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { SearchField } from "@avazal/ui/components/search-field";
import { Toolbar, ToolbarSpacer } from "@avazal/ui/components/toolbar";
import { useState } from "react";
import { queryFailure } from "@/chat/query-failure";
import { SearchIcon } from "@/components/chat/chat-icons";
import {
  CHANNEL_SORT_OPTIONS,
  CHANNEL_TYPE_OPTIONS,
  type ChannelFilter,
  filterChannels,
  MEMBERSHIP_OPTIONS,
  NO_CHANNEL_FILTER,
  SHARED_OPTIONS,
} from "@/components/chat/directory/channel-filters";
import { ChannelRow } from "@/components/chat/directory/channel-row";
import { CreateChannelButton } from "@/components/chat/directory/create-channel-button";
import { PLACEHOLDER_CHANNELS } from "@/components/chat/directory/directory-placeholders";
import { useChannelDirectory } from "@/components/chat/directory/use-directory-data";
import { useJoinChannel } from "@/components/chat/directory/use-join-channel";
import { FilterPill } from "@/components/chat/home/filter-pill";
import { HomeBody } from "@/components/chat/home/home-body";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { TogglePill } from "@/components/chat/home/toggle-pill";

export function ChannelsTab() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChannelFilter>(NO_CHANNEL_FILTER);
  const directory = useChannelDirectory(query);
  const join = useJoinChannel();
  const loaded = directory.data?.channels ?? null;
  const shown = filterChannels(loaded ?? PLACEHOLDER_CHANNELS, filter);
  const patch = (next: Partial<ChannelFilter>) =>
    setFilter((current) => ({ ...current, ...next }));
  return (
    <>
      <Toolbar>
        <SearchField>
          <SearchField.Icon render={<SearchIcon />} />
          <SearchField.Input
            onValue={setQuery}
            placeholder="Search for channels"
            value={query}
          />
        </SearchField>
        <FilterPill
          label="Channels"
          on={filter.membership !== NO_CHANNEL_FILTER.membership}
          onChange={(membership) => patch({ membership })}
          options={MEMBERSHIP_OPTIONS}
          value={filter.membership}
        />
        <FilterPill
          label="Channel type"
          on={filter.type !== NO_CHANNEL_FILTER.type}
          onChange={(type) => patch({ type })}
          options={CHANNEL_TYPE_OPTIONS}
          value={filter.type}
        />
        <FilterPill
          label="Shared"
          on={filter.shared !== NO_CHANNEL_FILTER.shared}
          onChange={(shared) => patch({ shared })}
          options={SHARED_OPTIONS}
          value={filter.shared}
        />
        <TogglePill
          label="Include archived"
          on={filter.archived}
          onChange={(archived) => patch({ archived })}
        />
        <ToolbarSpacer />
        <SortMenu
          onChange={(sort) => patch({ sort })}
          options={CHANNEL_SORT_OPTIONS}
          value={filter.sort}
        />
        <span className="ml-2 flex">
          <CreateChannelButton />
        </span>
      </Toolbar>
      <HomeBody
        className="px-3 pt-0 pb-6"
        empty={
          <EmptyState variant="list">
            <EmptyState.Content>
              <EmptyState.Title>No channels match</EmptyState.Title>
              <EmptyState.Description>
                Try another name or clear a filter.
              </EmptyState.Description>
            </EmptyState.Content>
          </EmptyState>
        }
        failure={queryFailure(directory)}
        isEmpty={shown.length === 0}
        loading={loaded === null}
      >
        <List>
          {shown.map((channel) => (
            <ChannelRow
              channel={channel}
              joining={
                join.isPending && join.variables === channel.conversation.id
              }
              key={channel.conversation.id}
              onJoin={() => join.mutate(channel.conversation.id)}
            />
          ))}
        </List>
      </HomeBody>
    </>
  );
}

import { List } from "@avazal/ui/components/list/list";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { Toolbar, ToolbarSpacer } from "@avazal/ui/components/toolbar";
import { HashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import {
  CHANNEL_SORT_OPTIONS,
  CHANNEL_TYPE_OPTIONS,
  type ChannelFilter,
  filterChannels,
  MEMBERSHIP_OPTIONS,
  NO_CHANNEL_FILTER,
  SHARED_OPTIONS,
} from "@/chat/channels/channel-filters";
import { queryFailure } from "@/chat/data/query-failure";
import { useChannelDirectory } from "@/chat/directory/use-directory-data";
import { SearchIcon } from "@/components/chat/chat-icons";
import { ChannelRow } from "@/components/chat/directory/channels/channel-row";
import { DirectoryCreateChannelButton } from "@/components/chat/directory/channels/create-channel-button";
import { useJoinChannel } from "@/components/chat/directory/channels/use-join-channel";
import { PLACEHOLDER_CHANNELS } from "@/components/chat/directory/directory-placeholders";
import { FilterPill } from "@/components/chat/home/filter-pill";
import { HomeBody } from "@/components/chat/home/home-body";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { TogglePill } from "@/components/chat/home/toggle-pill";

export function ChannelsTab() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChannelFilter>(NO_CHANNEL_FILTER);
  const directory = useChannelDirectory(query);
  const join = useJoinChannel("toast");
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
          <DirectoryCreateChannelButton />
        </span>
      </Toolbar>
      <HomeBody
        className="px-3 pt-0 pb-6"
        empty={
          <ListEmpty
            description="Try another name or clear a filter."
            glyph={HashIcon}
            title="No channels match"
            tone="missing"
          />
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

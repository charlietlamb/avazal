import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useState } from "react";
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
import { DirectoryToolbar } from "@/components/chat/directory/directory-toolbar";
import {
  FilterPill,
  SortMenu,
  TogglePill,
} from "@/components/chat/directory/filter-pill";
import { useChannelDirectory } from "@/components/chat/directory/use-directory-data";
import { useJoinChannel } from "@/components/chat/directory/use-join-channel";
import { PaneMessage } from "@/components/layout/pane-message";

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
      <DirectoryToolbar
        action={<CreateChannelButton />}
        onSearch={setQuery}
        placeholder="Search for channels"
        query={query}
        sort={
          <SortMenu
            onChange={(sort) => patch({ sort })}
            options={CHANNEL_SORT_OPTIONS}
            value={filter.sort}
          />
        }
      >
        <FilterPill
          label="Channels"
          onChange={(membership) => patch({ membership })}
          options={MEMBERSHIP_OPTIONS}
          value={filter.membership}
        />
        <FilterPill
          label="Channel type"
          onChange={(type) => patch({ type })}
          options={CHANNEL_TYPE_OPTIONS}
          value={filter.type}
        />
        <FilterPill
          label="Shared"
          onChange={(shared) => patch({ shared })}
          options={SHARED_OPTIONS}
          value={filter.shared}
        />
        <TogglePill
          label="Include archived"
          on={filter.archived}
          onChange={(archived) => patch({ archived })}
        />
      </DirectoryToolbar>
      <div className="min-h-0 flex-1 overflow-y-auto pb-6 [scrollbar-gutter:stable]">
        {loaded !== null && shown.length === 0 ? (
          <div className="flex justify-center pt-12">
            <PaneMessage
              description="Try another name or clear a filter."
              title="No channels match"
            />
          </div>
        ) : (
          <SkeletonScope loading={loaded === null}>
            <ul className="flex flex-col px-3">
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
            </ul>
          </SkeletonScope>
        )}
      </div>
    </>
  );
}

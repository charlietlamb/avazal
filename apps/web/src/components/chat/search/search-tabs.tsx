import type { SearchCounts, SearchType } from "@avazal/schema/chat/api/search";
import {
  ChatCircleIcon,
  ChatTextIcon,
  FileIcon,
  HashIcon,
  type Icon,
  NoteIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { SEARCH_TYPES, TYPE_LABEL } from "@/chat/search/search-filters";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const ICONS: Readonly<Record<SearchType, Icon>> = {
  messages: ChatTextIcon,
  dms: ChatCircleIcon,
  files: FileIcon,
  people: UserIcon,
  channels: HashIcon,
  canvases: NoteIcon,
};

export function SearchTabs({
  counts,
  query,
  type,
}: {
  readonly counts: SearchCounts;
  readonly query: string;
  readonly type: SearchType;
}) {
  const { capabilities } = useChatDirectory();
  const types = SEARCH_TYPES.filter(
    (candidate) => candidate !== "canvases" || capabilities?.canvases === true
  );
  return (
    <HomeTabBar label="Result types">
      {types.map((candidate) => (
        <HomeTab
          active={candidate === type}
          count={counts[candidate]}
          icon={ICONS[candidate]}
          key={candidate}
          to={{ kind: "search", query, type: candidate }}
        >
          {TYPE_LABEL[candidate]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}

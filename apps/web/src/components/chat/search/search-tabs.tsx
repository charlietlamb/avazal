import type { SearchCounts, SearchType } from "@avazal/schema/chat-search-api";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import {
  ChatCircleIcon,
  ChatTextIcon,
  FileIcon,
  HashIcon,
  type Icon,
  NoteIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { SEARCH_TYPES, TYPE_LABEL } from "@/chat/search-filters";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";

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
    <HeaderBar
      className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden"
      size="sm"
    >
      <HomeTabs label="Result types">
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
      </HomeTabs>
    </HeaderBar>
  );
}

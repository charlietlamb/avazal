import type { SearchCounts, SearchType } from "@avazal/schema/chat/api/search";
import {
  ChatCircleIcon,
  ChatTextIcon,
  FileIcon,
  HashIcon,
  type Icon,
  MagnifyingGlassIcon,
  NoteIcon,
  UserIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import {
  SEARCH_TYPES,
  TYPE_LABEL,
  typeCount,
} from "@/chat/search/search-filters";
import type { SearchView } from "@/chat/view/chat-view";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const ICONS: Readonly<Record<SearchType, Icon>> = {
  all: MagnifyingGlassIcon,
  messages: ChatTextIcon,
  dms: ChatCircleIcon,
  files: FileIcon,
  people: UserIcon,
  channels: HashIcon,
  canvases: NoteIcon,
};

export function SearchTabs({
  aside,
  counts,
  view,
}: {
  readonly aside: ReactNode;
  readonly counts: SearchCounts;
  readonly view: SearchView;
}) {
  const { capabilities } = useChatDirectory();
  const types = SEARCH_TYPES.filter(
    (candidate) => candidate !== "canvases" || capabilities?.canvases === true
  );
  return (
    <HomeTabBar aside={aside} label="Result types">
      {types.map((candidate) => (
        <HomeTab
          active={candidate === view.type}
          count={typeCount(counts, candidate)}
          icon={ICONS[candidate]}
          key={candidate}
          to={{ ...view, type: candidate }}
        >
          {TYPE_LABEL[candidate]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}

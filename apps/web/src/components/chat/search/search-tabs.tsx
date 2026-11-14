import type { SearchCounts, SearchType } from "@avazal/schema/chat/api/search";
import type { ReactNode } from "react";
import {
  SEARCH_TYPES,
  TYPE_LABEL,
  typeCount,
} from "@/chat/search/search-filters";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SearchTabs({
  aside,
  counts,
  query,
  type,
}: {
  readonly aside: ReactNode;
  readonly counts: SearchCounts;
  readonly query: string;
  readonly type: SearchType;
}) {
  const { capabilities } = useChatDirectory();
  const types = SEARCH_TYPES.filter(
    (candidate) => candidate !== "canvases" || capabilities?.canvases === true
  );
  return (
    <HomeTabBar aside={aside} label="Result types">
      {types.map((candidate) => (
        <HomeTab
          active={candidate === type}
          count={typeCount(counts, candidate)}
          key={candidate}
          to={{ kind: "search", query, type: candidate }}
        >
          {TYPE_LABEL[candidate]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}

import { commandItem } from "@/command-menu/command-item";
import { RECENT_HEADING } from "@/command-menu/command-menu-view";
import { useCommandSource } from "@/command-menu/command-sources";
import { recentPlaceKey } from "@/command-menu/recent-place-key";
import {
  type RecentPlace,
  useRecentPlaces,
} from "@/command-menu/recent-places";
import { RecentPlaceIcon } from "@/components/shell/recent-place-icon";
import { TabMarkIcon } from "@/components/shell/tab-mark-icon";
import { useTabView } from "@/components/tabs/tab-view";
import { recentPlaceKind } from "@/tabs/recent-place-kind";
import {
  isChatHomeTab,
  isChatTab,
  isDocumentTab,
  isSectionTab,
  isThreadTab,
} from "@/tabs/tab-schema";
import { useOpenTab } from "@/tabs/use-open-tab";

const SHOWN = 5;

const appOf = (place: RecentPlace) => {
  if (isChatTab(place) || isChatHomeTab(place)) {
    return "chat";
  }
  if (isSectionTab(place) && place.id === "calendar") {
    return "calendar";
  }
  return isDocumentTab(place) ? "files" : "mail";
};

export function useRecentPlacesSource() {
  const places = useRecentPlaces();
  const open = useOpenTab();
  const viewOf = useTabView();
  useCommandSource({
    scope: "global",
    build: () => [
      {
        heading: RECENT_HEADING,
        kind: "places",
        shown: "browsing",
        items: places.slice(0, SHOWN).map((place) =>
          commandItem({
            app: appOf(place),
            key: recentPlaceKey(place),
            label: viewOf(place).title,
            hint: recentPlaceKind(place),
            icon:
              isChatTab(place) || isThreadTab(place) ? (
                <RecentPlaceIcon place={place} />
              ) : (
                <TabMarkIcon mark={viewOf(place).mark} />
              ),
            onSelect: () => open(place),
            tab: place,
          })
        ),
      },
    ],
  });
}

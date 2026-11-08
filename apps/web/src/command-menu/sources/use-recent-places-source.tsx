import { commandItem } from "@/command-menu/command-item";
import { RECENT_HEADING } from "@/command-menu/command-menu-view";
import { recentPlaceKey } from "@/command-menu/recent/recent-place-key";
import { recentPlaceSpace } from "@/command-menu/recent/recent-place-space";
import { useRecentPlaces } from "@/command-menu/recent/recent-places";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { RecentPlaceIcon } from "@/components/shell/command-menu/recent-place-icon";
import { TabMarkIcon } from "@/components/shell/tab-mark-icon";
import { useTabView } from "@/components/tabs/tab-view";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { recentPlaceKind } from "@/tabs/store/recent-place-kind";
import { isChatTab, isThreadTab } from "@/tabs/store/tab-schema";

const SHOWN = 5;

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
            app: recentPlaceSpace(place),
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

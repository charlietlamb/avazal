import { useNavigate } from "@tanstack/react-router";
import { commandItem } from "@/command-menu/command-item";
import { RECENT_HEADING } from "@/command-menu/command-menu-view";
import { useCommandSource } from "@/command-menu/command-sources";
import { recentPlaceKey } from "@/command-menu/recent-place-key";
import {
  type RecentPlace,
  useRecentPlaces,
} from "@/command-menu/recent-places";
import { RecentPlaceIcon } from "@/components/shell/recent-place-icon";
import { patchSearch } from "@/mail/mail-navigation";
import { type ChatTabGlyph, isChatTab } from "@/tabs/tab-model";
import { chatTabSearch } from "@/tabs/use-open-tab";

const CHAT_KIND: Readonly<Record<ChatTabGlyph, string>> = {
  channel: "Channel",
  private: "Channel",
  person: "Direct message",
  group: "Group message",
};

const placeLabel = (place: RecentPlace) =>
  isChatTab(place) ? place.title : place.subject || "(no subject)";

const placeKind = (place: RecentPlace) =>
  isChatTab(place) ? CHAT_KIND[place.glyph] : "Mail";

export function useRecentPlacesSource() {
  const navigate = useNavigate();
  const places = useRecentPlaces();
  const open = (place: RecentPlace) => {
    if (isChatTab(place)) {
      navigate({ to: "/chat", search: chatTabSearch(place) }).catch(
        () => undefined
      );
      return;
    }
    navigate({ to: "/", search: patchSearch({ thread: place.id })({}) }).catch(
      () => undefined
    );
  };
  useCommandSource({
    scope: "global",
    build: () => [
      {
        heading: RECENT_HEADING,
        kind: "places",
        shown: "browsing",
        items: places.map((place) =>
          commandItem({
            app: isChatTab(place) ? "chat" : "mail",
            key: recentPlaceKey(place),
            label: placeLabel(place),
            hint: placeKind(place),
            icon: <RecentPlaceIcon place={place} />,
            onSelect: () => open(place),
            tab: place,
          })
        ),
      },
    ],
  });
}

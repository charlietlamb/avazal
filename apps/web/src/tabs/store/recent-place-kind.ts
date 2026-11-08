import type { RecentPlace } from "@/command-menu/recent/recent-places";
import {
  type ChatTabGlyph,
  isChatTab,
  isDocumentTab,
  isHomeTab,
  isSectionTab,
  isSettingsTab,
} from "@/tabs/store/tab-schema";

const CHAT_KIND: Readonly<Record<ChatTabGlyph, string>> = {
  channel: "Channel",
  private: "Channel",
  person: "Direct message",
  group: "Group message",
};

export const recentPlaceKind = (place: RecentPlace) => {
  if (isChatTab(place)) {
    return CHAT_KIND[place.glyph];
  }
  if (isDocumentTab(place)) {
    return "Document";
  }
  if (isSectionTab(place) || isHomeTab(place) || isSettingsTab(place)) {
    return "Page";
  }
  return "Mail";
};

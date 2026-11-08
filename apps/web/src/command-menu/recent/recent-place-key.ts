import type { RecentPlace } from "@/command-menu/recent/recent-places";
import { isChatTab, isThreadTab } from "@/tabs/store/tab-schema";

export const conversationKey = (id: string) => `conversation:${id}`;

export const threadKey = (id: string) => `thread:${id}`;

export const recentPlaceKey = (place: RecentPlace) => {
  if (isChatTab(place)) {
    return conversationKey(place.id);
  }
  return isThreadTab(place) ? threadKey(place.id) : `${place.kind}:${place.id}`;
};

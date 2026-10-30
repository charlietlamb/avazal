import type { RecentPlace } from "@/command-menu/recent-places";
import { isChatTab, isThreadTab } from "@/tabs/tab-model";

export const conversationKey = (id: string) => `conversation:${id}`;

export const threadKey = (id: string) => `thread:${id}`;

export const recentPlaceKey = (place: RecentPlace) => {
  if (isChatTab(place)) {
    return conversationKey(place.id);
  }
  return isThreadTab(place) ? threadKey(place.id) : `${place.kind}:${place.id}`;
};

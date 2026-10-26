import type { RecentPlace } from "@/command-menu/recent-places";
import { isChatTab } from "@/tabs/tab-model";

export const conversationKey = (id: string) => `conversation:${id}`;

export const threadKey = (id: string) => `thread:${id}`;

export const recentPlaceKey = (place: RecentPlace) =>
  isChatTab(place) ? conversationKey(place.id) : threadKey(place.id);

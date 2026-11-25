import type { SearchPage } from "@avazal/schema/chat/api/search";
import { placeholderActivity } from "@/chat/view/placeholders";

const PLACEHOLDER_HITS = 4;

export const placeholderSearch = (now: Date): SearchPage => {
  const activity = placeholderActivity(now, PLACEHOLDER_HITS);
  return {
    counts: {
      messages: PLACEHOLDER_HITS,
      dms: 0,
      files: 0,
      people: 0,
      channels: 0,
      canvases: 0,
    },
    messages: activity.items.map((item) => ({
      message: { ...item.message, author: { _tag: "Unknown" } },
      source: "local",
    })),
    more: false,
    files: [],
    people: [],
    channels: [],
    conversations: activity.conversations,
    members: [],
    provider: "unused",
  };
};

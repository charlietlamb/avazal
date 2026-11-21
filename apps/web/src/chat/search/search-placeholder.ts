import type { SearchPage } from "@avazal/schema/chat/api/search";
import { placeholderActivity } from "@/chat/view/placeholders";

const PLACEHOLDER_HITS = 4;

export const placeholderSearch = (now: Date): SearchPage => ({
  counts: {
    messages: 0,
    dms: 0,
    files: 0,
    people: 0,
    channels: 0,
    canvases: 0,
  },
  messages: placeholderActivity(now)
    .items.slice(0, PLACEHOLDER_HITS)
    .map((item) => ({ message: item.message, source: "local" })),
  more: false,
  files: [],
  people: [],
  channels: [],
  conversations: [],
  members: [],
  provider: "unused",
});

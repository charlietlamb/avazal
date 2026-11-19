import type { ConversationId } from "@avazal/schema/chat/ids";
import { validateChatSearch } from "@/chat/search/chat-search";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import { chatView } from "@/chat/view/chat-view";
import { isChatPath } from "@/tabs/store/tab-location";

const streamAt = (href: string): ConversationId | null => {
  const url = new URL(href, "http://pane");
  if (!isChatPath(url.pathname)) {
    return null;
  }
  const view = chatView(validateChatSearch(parseChatSearch(url.search)));
  return view.kind === "conversation" && view.threadId === null
    ? view.conversationId
    : null;
};

export const shownConversations = (
  activeId: string | null,
  paneHrefs: readonly string[]
): ReadonlySet<string> =>
  new Set([activeId, ...paneHrefs.map(streamAt)].filter((id) => id !== null));

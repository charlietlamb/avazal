import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { TabEntry } from "@/chat/channels/conversation-tabs";
import { panelParam } from "@/chat/search/chat-search-patches";
import type { ChatTab, ChatTabGlyph } from "@/tabs/store/tab-schema";

const GLYPHS: Readonly<Record<Conversation["kind"], ChatTabGlyph>> = {
  channel: "channel",
  private: "private",
  dm: "person",
  group: "group",
  self: "person",
};

const stripTitle = (title: string, view?: TabEntry) => {
  if (view === undefined || view.panel.kind === "messages") {
    return title;
  }
  return view.panel.kind === "files" ? `${title} · ${view.label}` : view.label;
};

const chatTabId = (conversationId: ConversationId, panel?: string) =>
  panel === undefined ? conversationId : `${conversationId}:${panel}`;

export const chatStripTab = (
  conversation: Conversation,
  workspaceId: ChatWorkspaceId,
  title: string,
  image: string | null,
  view?: TabEntry
): ChatTab => {
  const panel = view === undefined ? undefined : panelParam(view.panel);
  return {
    id: chatTabId(conversation.id, panel),
    kind: "chat",
    conversationId: conversation.id,
    workspaceId,
    title: stripTitle(title, view),
    glyph: GLYPHS[conversation.kind],
    image,
    ...(panel === undefined ? {} : { panel }),
  };
};

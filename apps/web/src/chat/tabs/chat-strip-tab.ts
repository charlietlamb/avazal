import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatTab, ChatTabGlyph } from "@/tabs/store/tab-schema";

const GLYPHS: Readonly<Record<Conversation["kind"], ChatTabGlyph>> = {
  channel: "channel",
  private: "private",
  dm: "person",
  group: "group",
  self: "person",
};

export const chatStripTab = (
  conversation: Conversation,
  workspaceId: ChatWorkspaceId,
  title: string,
  image: string | null
): ChatTab => ({
  id: conversation.id,
  kind: "chat",
  workspaceId,
  title,
  glyph: GLYPHS[conversation.kind],
  image,
});

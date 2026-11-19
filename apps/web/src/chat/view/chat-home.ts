import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatSearch } from "@/chat/view/chat-view";

const CHANNEL_KINDS: ReadonlySet<Conversation["kind"]> = new Set([
  "channel",
  "private",
]);

const LEADING_HASH = /^#/;

export const channelKey = (name: string) =>
  name.trim().replace(LEADING_HASH, "").toLowerCase();

export const homeChannels = (rows: readonly SidebarRow[]) =>
  rows
    .map((row) => row.conversation)
    .filter(
      (conversation): conversation is Conversation & { name: string } =>
        CHANNEL_KINDS.has(conversation.kind) &&
        !conversation.archived &&
        conversation.name !== null
    );

export const chatHomeSearch = (
  channel: string | null,
  rows: readonly SidebarRow[]
): ChatSearch => {
  const channels = homeChannels(rows);
  const home =
    channels.find(
      (conversation) =>
        channel !== null &&
        channelKey(conversation.name) === channelKey(channel)
    ) ?? channels[0];
  return home === undefined ? {} : { conversation: home.id };
};

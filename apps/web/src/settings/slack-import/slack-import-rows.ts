import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChannelImport } from "@avazal/schema/chat/connections/import-settings";
import {
  conversationTitle,
  type Members,
} from "@/chat/directory/chat-directory";

export interface ChannelRow extends ChannelImport {
  readonly external: boolean;
  readonly title: string;
}

const titleOf = (conversation: Conversation, members: Members) =>
  conversation.dmMemberId === null
    ? `#${conversationTitle(conversation, members)}`
    : conversationTitle(conversation, members);

const describe = (conversation: Conversation, members: Members) => ({
  external: conversation.shared === "external",
  title: titleOf(conversation, members),
});

export const channelRows = (
  imports: readonly ChannelImport[],
  conversations: ReadonlyMap<string, Conversation>,
  unjoined: readonly DirectoryChannel[],
  members: Members
) => {
  const known = new Set(imports.map((row) => row.conversationId));
  const tracked = imports.flatMap((row): ChannelRow[] => {
    const conversation = conversations.get(row.conversationId);
    return conversation === undefined
      ? []
      : [{ ...row, ...describe(conversation, members) }];
  });
  const offered = unjoined
    .filter(
      (channel) => !(channel.joined || known.has(channel.conversation.id))
    )
    .map(
      (channel): ChannelRow => ({
        conversationId: channel.conversation.id,
        enabled: false,
        joined: false,
        history: "waiting",
        messages: 0,
        ...describe(channel.conversation, members),
      })
    );
  return [...tracked, ...offered].sort((a, b) =>
    a.title.localeCompare(b.title)
  );
};

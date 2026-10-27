import type { Conversation } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ComponentType } from "react";
import { type ChatCommandId, chatCommandLabel } from "@/chat/chat-commands";
import {
  conversationSpeaker,
  conversationTitle,
  type Members,
  sidebarSections,
} from "@/chat/chat-directory";
import { chatStripTab } from "@/chat/chat-strip-tab";
import type { ChatView } from "@/chat/chat-view";
import { commandItem } from "@/command-menu/command-item";
import type { CommandMenuGroup } from "@/command-menu/command-menu-types";
import { conversationKey } from "@/command-menu/recent-place-key";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { PaperPlaneIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";
import {
  MenuActivityGlyph,
  MenuComposeGlyph,
  MenuLaterGlyph,
  MenuThreadsGlyph,
} from "@/components/shell/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";

type MenuGlyph = ComponentType<{ readonly className?: string }>;

type ChatMenuCommand = readonly [ChatCommandId, MenuGlyph, string | null];

const CHAT_GO_TO: readonly ChatMenuCommand[] = [
  ["chat.activity", MenuActivityGlyph, null],
  ["chat.threads", MenuThreadsGlyph, null],
  ["chat.later", MenuLaterGlyph, null],
  ["chat.drafts", PaperPlaneIcon, null],
  ["chat.huddles", HuddleIcon, null],
];

const CHAT_ACTIONS: readonly ChatMenuCommand[] = [
  ["chat.newMessage", MenuComposeGlyph, "C"],
];

const CONVERSATION_KIND: Readonly<Record<Conversation["kind"], string>> = {
  channel: "Channel",
  private: "Channel",
  dm: "Direct message",
  self: "Direct message",
  group: "Group message",
};

export interface ChatMenuInput {
  readonly me: ExternalId | null;
  readonly members: Members;
  readonly rows: readonly SidebarRow[];
  readonly run: (id: ChatCommandId) => void;
  readonly show: (view: ChatView) => void;
}

const conversationGroup = ({
  me,
  members,
  rows,
  show,
}: ChatMenuInput): CommandMenuGroup => {
  const title = (row: SidebarRow) =>
    conversationTitle(row.conversation, members);
  const { channels, direct } = sidebarSections(rows, null, {
    hideMuted: false,
    sort: "alphabetical",
    title: (conversation) => conversationTitle(conversation, members),
  });
  return {
    heading: "Conversations",
    kind: "places",
    shown: "searching",
    items: [...channels, ...direct].map((row) => {
      const speaker = conversationSpeaker(row.conversation, members, me);
      return {
        ...commandItem({
          key: conversationKey(row.conversation.id),
          label: title(row),
          hint: CONVERSATION_KIND[row.conversation.kind],
          icon:
            speaker === null ? (
              <ConversationIcon
                className="size-3.75 shrink-0 text-icon group-data-[selected=true]/command-item:text-ink-secondary"
                conversation={row.conversation}
              />
            ) : (
              <ChatAvatar size="xs" speaker={speaker} />
            ),
          onSelect: () =>
            show({
              kind: "conversation",
              conversationId: row.conversation.id,
              threadId: null,
            }),
        }),
        tab: chatStripTab(
          row.conversation,
          row.conversation.workspaceId,
          title(row),
          speaker?.imageUrl ?? null
        ),
        unread: !row.muted && (row.unread > 0 || row.mentions > 0),
      };
    }),
  };
};

const commandGroup = (
  heading: string,
  commands: readonly ChatMenuCommand[],
  run: (id: ChatCommandId) => void
): CommandMenuGroup => ({
  heading,
  items: commands.map(([id, glyph, hint]) =>
    commandItem({
      key: id,
      label: chatCommandLabel(id),
      hint,
      icon: <CommandMenuIcon icon={glyph} />,
      onSelect: () => run(id),
    })
  ),
});

export const chatMenuGroups = (
  input: ChatMenuInput
): readonly CommandMenuGroup[] => [
  commandGroup("Go to", CHAT_GO_TO, input.run),
  commandGroup("Actions", CHAT_ACTIONS, input.run),
  conversationGroup(input),
];

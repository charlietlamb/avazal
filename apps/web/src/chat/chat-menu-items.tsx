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
import type { ChatView } from "@/chat/chat-view";
import { commandItem } from "@/command-menu/command-item";
import type { CommandMenuGroup } from "@/command-menu/command-menu-types";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import {
  ActivityIcon,
  BookmarkIcon,
  PaperPlaneIcon,
  ThreadsIcon,
} from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";
import { ComposeIcon, SearchIcon } from "@/components/mail/nav-icons";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";

type MenuGlyph = ComponentType<{ readonly className?: string }>;

const CHAT_ACTIONS: readonly (readonly [
  ChatCommandId,
  MenuGlyph,
  string | null,
])[] = [
  ["chat.newMessage", ComposeIcon, "C"],
  ["chat.activity", ActivityIcon, null],
  ["chat.threads", ThreadsIcon, null],
  ["chat.drafts", PaperPlaneIcon, null],
  ["chat.later", BookmarkIcon, null],
  ["chat.files", FileOutlineIcon, null],
];

export interface ChatMenuInput {
  readonly me: ExternalId | null;
  readonly members: Members;
  readonly query: string;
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
    items: [...channels, ...direct].map((row) => {
      const speaker = conversationSpeaker(row.conversation, members, me);
      return commandItem({
        key: `conversation:${row.conversation.id}`,
        label: title(row),
        hint: null,
        icon:
          speaker === null ? (
            <ConversationIcon
              className="size-3.5 shrink-0 text-ink-muted"
              conversation={row.conversation}
            />
          ) : (
            <ChatAvatar className="rounded-xs" size="xs" speaker={speaker} />
          ),
        onSelect: () =>
          show({
            kind: "conversation",
            conversationId: row.conversation.id,
            threadId: null,
          }),
      });
    }),
  };
};

const searchGroup = ({ query, show }: ChatMenuInput): CommandMenuGroup => {
  const text = query.trim();
  return {
    heading: "Search",
    items:
      text === ""
        ? []
        : [
            {
              ...commandItem({
                key: "chat:search",
                label: `Search messages for “${text}”`,
                hint: null,
                icon: <CommandMenuIcon icon={SearchIcon} />,
                onSelect: () =>
                  show({ kind: "search", query: text, type: "messages" }),
              }),
              alwaysShown: true,
            },
          ],
  };
};

export const chatMenuGroups = (
  input: ChatMenuInput
): readonly CommandMenuGroup[] => [
  {
    heading: "Actions",
    items: CHAT_ACTIONS.map(([id, glyph, hint]) =>
      commandItem({
        key: id,
        label: chatCommandLabel(id),
        hint,
        icon: <CommandMenuIcon icon={glyph} />,
        onSelect: () => input.run(id),
      })
    ),
  },
  conversationGroup(input),
  searchGroup(input),
];

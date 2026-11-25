import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { DEFAULT_SECTIONS } from "@avazal/schema/chat/sidebar/sections";
import type { ComponentType } from "react";
import { channelExternalOrgs, type Orgs } from "@/chat/channels/channel-admin";
import {
  type ChatCommandId,
  chatCommandLabel,
} from "@/chat/commands/chat-commands";
import {
  conversationSpeaker,
  conversationTitle,
  type Members,
  type Speaker,
} from "@/chat/directory/chat-directory";
import { sidebarGroups } from "@/chat/sidebar/sidebar-groups";
import { chatStripTab } from "@/chat/tabs/chat-strip-tab";
import { commandItem } from "@/command-menu/command-item";
import type { CommandMenuGroup } from "@/command-menu/command-menu-types";
import { conversationKey } from "@/command-menu/recent/recent-place-key";
import { PaperPlaneIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";
import { OrgIcon } from "@/components/chat/workspace/org-badge";
import {
  MenuActivityGlyph,
  MenuComposeGlyph,
  MenuLaterGlyph,
  MenuThreadsGlyph,
} from "@/components/shell/command-menu/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import type { ChatTab } from "@/tabs/store/tab-schema";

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

export const CONVERSATION_KIND: Readonly<Record<Conversation["kind"], string>> =
  {
    channel: "Channel",
    private: "Channel",
    dm: "Direct message",
    self: "Direct message",
    group: "Group message",
  };

export interface ConversationPlaces {
  readonly me: ExternalId | null;
  readonly members: Members;
  readonly open: (tab: ChatTab) => void;
  readonly orgs: Orgs;
  readonly rows: readonly SidebarRow[];
}

const conversationMark = (
  row: SidebarRow,
  speaker: Speaker | null,
  orgs: Orgs
) => {
  if (speaker !== null) {
    return <ChatAvatar size="xs" speaker={speaker} />;
  }
  const org = channelExternalOrgs(row, orgs)[0];
  if (org !== undefined) {
    return (
      <OrgIcon
        className="size-3.75 shrink-0 rounded-xs text-4xs leading-2.5"
        org={org}
      />
    );
  }
  return (
    <ConversationIcon
      className="size-3.75 shrink-0 text-icon group-data-[selected=true]/command-item:text-ink-secondary"
      conversation={row.conversation}
    />
  );
};

export const conversationGroup = ({
  me,
  members,
  open,
  orgs,
  rows,
}: ConversationPlaces): CommandMenuGroup => {
  const title = (row: SidebarRow) =>
    conversationTitle(row.conversation, members);
  const ordered = sidebarGroups(DEFAULT_SECTIONS, rows, null, {
    hideMuted: false,
    now: 0,
    show: "all",
    slack: null,
    sort: "alphabetical",
    title: (conversation) => conversationTitle(conversation, members),
  }).flatMap((group) => group.rows);
  return {
    heading: "Conversations",
    kind: "places",
    shown: "searching",
    items: ordered.map((row) => {
      const speaker = conversationSpeaker(row.conversation, members, me);
      const tab = chatStripTab(
        row.conversation,
        row.conversation.workspaceId,
        title(row),
        speaker?.imageUrl ?? null
      );
      return {
        ...commandItem({
          key: conversationKey(row.conversation.id),
          label: title(row),
          hint: CONVERSATION_KIND[row.conversation.kind],
          icon: conversationMark(row, speaker, orgs),
          onSelect: () => open(tab),
        }),
        demoted: speaker?.isApp === true,
        tab,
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

/* Registered globally so Slack's views are reachable from any screen. */
export const chatViewsGroup = (
  run: (id: ChatCommandId) => void
): CommandMenuGroup => ({
  ...commandGroup("Slack", CHAT_GO_TO, run),
  shown: "searching",
});

export const chatMenuGroups = (
  run: (id: ChatCommandId) => void
): readonly CommandMenuGroup[] => [
  commandGroup("Go to", CHAT_GO_TO, run),
  commandGroup("Actions", CHAT_ACTIONS, run),
];

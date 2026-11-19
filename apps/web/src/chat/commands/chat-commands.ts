import type { MenuCommand } from "@avazal/schema/desktop/desktop";
import type { ChatView } from "@/chat/view/chat-view";
import { keysOf } from "@/keyboard/keyboard-store";
import { appMenuCommands, menuCommand } from "@/keyboard/menu-commands";
import type { ShortcutId } from "@/keyboard/shortcuts";

interface ChatCommand {
  readonly group: string;
  readonly keysFrom?: ShortcutId;
  readonly label: string;
  readonly view?: ChatView;
}

const CHAT_COMMANDS = {
  "chat.closeTab": {
    keysFrom: "tabs.close",
    label: "Close tab",
    group: "Navigate",
  },
  "chat.activity": {
    label: "Notifications",
    group: "Navigate",
    view: { kind: "activity", tab: "unread" },
  },
  "chat.threads": {
    label: "Threads",
    group: "Navigate",
    view: { kind: "activity", tab: "threads" },
  },
  "chat.drafts": {
    label: "Drafts & sent",
    group: "Navigate",
    view: { kind: "drafts", tab: "drafts" },
  },
  "chat.huddles": {
    label: "Huddles",
    group: "Navigate",
    view: { kind: "huddles" },
  },
  "chat.later": {
    label: "Later",
    group: "Navigate",
    view: { kind: "later", state: "in_progress" },
  },
  "chat.search": {
    label: "Search",
    group: "Navigate",
    view: { kind: "search", query: "", type: "all" },
  },
  "chat.newMessage": {
    keysFrom: "chat.newMessage",
    label: "New message",
    group: "Compose",
  },
} as const satisfies Record<string, ChatCommand>;

export type ChatCommandId = keyof typeof CHAT_COMMANDS;

const COMMANDS: Readonly<Record<ChatCommandId, ChatCommand>> = CHAT_COMMANDS;

const IDS = Object.keys(COMMANDS) as ChatCommandId[];

export const isChatCommandId = (id: string): id is ChatCommandId =>
  id in CHAT_COMMANDS;

export const chatCommandView = (id: ChatCommandId): ChatView | null =>
  COMMANDS[id].view ?? null;

export const chatCommandLabel = (id: ChatCommandId) => COMMANDS[id].label;

export const chatMenuCommands = (): readonly MenuCommand[] => [
  ...IDS.map((id) => {
    const { group, keysFrom, label } = COMMANDS[id];
    return menuCommand(
      id,
      label,
      group,
      keysFrom ? keysOf(keysFrom, true) : []
    );
  }),
  ...appMenuCommands(),
];

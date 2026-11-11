import type { MenuCommand } from "@avazal/schema/desktop/desktop";
import { type KeyInput, keyToken } from "@avazal/ui/lib/keyboard/key-chord";
import type { ChatView } from "@/chat/view/chat-view";
import {
  acceleratorOf,
  type KeyGroup,
  keysFor,
  menuCommandOf,
} from "@/mail/commands/keymap";

interface ChatCommand {
  readonly desktopKeys?: string;
  readonly group: KeyGroup;
  readonly label: string;
  readonly view?: ChatView;
}

const CHAT_COMMANDS = {
  "chat.closeTab": {
    desktopKeys: "mod+w",
    label: "Close tab",
    group: "Navigate",
  },
  "chat.activity": {
    label: "Activity",
    group: "Navigate",
    view: { kind: "activity", tab: "unread" },
  },
  "chat.threads": {
    label: "Threads",
    group: "Navigate",
    view: { kind: "threads" },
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
    view: { kind: "search", query: "", type: "messages" },
  },
  "chat.newMessage": {
    desktopKeys: "mod+n",
    label: "New message",
    group: "Compose",
  },
  "settings.open": {
    desktopKeys: keysFor("settings.open"),
    label: "Settings",
    group: "App",
  },
} as const satisfies Record<string, ChatCommand>;

export type ChatCommandId = keyof typeof CHAT_COMMANDS;

const COMMANDS: Readonly<Record<ChatCommandId, ChatCommand>> = CHAT_COMMANDS;

const ENTRIES = Object.entries(COMMANDS) as [ChatCommandId, ChatCommand][];

export const isChatCommandId = (id: string): id is ChatCommandId =>
  id in CHAT_COMMANDS;

export const chatCommandView = (id: ChatCommandId): ChatView | null =>
  COMMANDS[id].view ?? null;

export const chatCommandLabel = (id: ChatCommandId) => COMMANDS[id].label;

export const chatDesktopCommand = (input: KeyInput): ChatCommandId | null => {
  const token = keyToken(input);
  return (
    ENTRIES.find(([, command]) => command.desktopKeys === token)?.[0] ?? null
  );
};

export const chatMenuCommands = (): readonly MenuCommand[] => [
  ...ENTRIES.map(([id, command]) => ({
    id,
    label: command.label,
    group: command.group,
    ...(command.desktopKeys
      ? { accelerator: acceleratorOf(command.desktopKeys) }
      : {}),
  })),
  menuCommandOf("sidebar.toggle"),
];

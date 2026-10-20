import type { InboxPage } from "@avazal/schema/mail";
import type {
  SmartLabel,
  SmartLabelId,
  StoredTab,
} from "@avazal/schema/mail-ai";
import { senderName } from "@/mail/addresses";
import {
  type CommandId,
  keyGlyphs,
  keysFor,
  labelFor,
  type ModKey,
} from "@/mail/keymap";
import { type MailView, viewTitle } from "@/mail/mail-view";
import { MOVE_TARGETS, TABS } from "@/mail/tabs";
import {
  SETTINGS_ENTRIES,
  type SettingsPath,
} from "@/settings/settings-sections";

export type ActionIcon =
  | "compose"
  | "done"
  | "forward"
  | "label"
  | "move"
  | "read"
  | "settings"
  | "shortcuts"
  | "theme"
  | "view";

type MenuEffect =
  | { readonly kind: "command"; readonly id: CommandId }
  | { readonly kind: "move"; readonly tab: StoredTab }
  | { readonly kind: "label"; readonly id: SmartLabelId }
  | { readonly kind: "settings"; readonly to: SettingsPath };

export interface ActionItem {
  readonly effect: MenuEffect;
  readonly hint: string | null;
  readonly icon: ActionIcon;
  readonly key: string;
  readonly label: string;
}

export interface ThreadItem {
  readonly key: string;
  readonly meta: string;
  readonly subject: string;
  readonly threadId: string;
  readonly view: MailView;
}

export interface ViewThreads {
  readonly page: InboxPage | undefined;
  readonly view: MailView;
}

const GLOBAL_COMMANDS: readonly (readonly [CommandId, ActionIcon])[] = [
  ["compose.open", "compose"],
  ["help.toggle", "shortcuts"],
  ["theme.toggle", "theme"],
  ["settings.open", "settings"],
  ["go.inbox", "view"],
  ["go.waiting", "view"],
  ["go.updates", "view"],
  ["go.other", "view"],
  ["go.drafts", "view"],
  ["go.scheduled", "view"],
];

const commandItem =
  (mod: ModKey) =>
  ([id, icon]: readonly [CommandId, ActionIcon]): ActionItem => ({
    key: id,
    label: labelFor(id),
    hint: keyGlyphs(keysFor(id), mod).join(" "),
    icon,
    effect: { kind: "command", id },
  });

const moveItem = (tab: StoredTab): ActionItem => ({
  key: `move:${tab}`,
  label: `Move sender to ${TABS[tab].label}`,
  hint: null,
  icon: "move",
  effect: { kind: "move", tab },
});

const labelItem = (label: SmartLabel): ActionItem => ({
  key: `label:${label.id}`,
  label: `Go to ${label.name}`,
  hint: null,
  icon: "label",
  effect: { kind: "label", id: label.id },
});

const settingsItems: readonly ActionItem[] = SETTINGS_ENTRIES.map((entry) => ({
  key: `settings:${entry.id}`,
  label: entry.command,
  hint: null,
  icon: "settings",
  effect: { kind: "settings", to: entry.to },
}));

export interface MenuThread {
  readonly unread: boolean;
}

const threadActions = (thread: MenuThread, mod: ModKey) => [
  commandItem(mod)(["thread.done", "done"]),
  commandItem(mod)([thread.unread ? "thread.read" : "thread.unread", "read"]),
  commandItem(mod)(["thread.forward", "forward"]),
  ...MOVE_TARGETS.map(moveItem),
];

export const menuActions = ({
  thread,
  labels,
  mod,
}: {
  readonly thread: MenuThread | null;
  readonly labels: readonly SmartLabel[];
  readonly mod: ModKey;
}): readonly ActionItem[] => [
  ...(thread ? threadActions(thread, mod) : []),
  ...GLOBAL_COMMANDS.map(commandItem(mod)),
  ...labels.map(labelItem),
  ...settingsItems,
];

export const menuThreads = (
  groups: readonly ViewThreads[]
): readonly ThreadItem[] => {
  const seen = new Set<string>();
  return groups.flatMap(({ view, page }) =>
    (page?.threads ?? []).flatMap((thread) => {
      if (seen.has(thread.id)) {
        return [];
      }
      seen.add(thread.id);
      return [
        {
          key: thread.id,
          threadId: thread.id,
          view,
          subject: thread.subject || "(no subject)",
          meta: `${senderName(thread.from, thread.fromEmail)} · ${viewTitle(view, null)}`,
        },
      ];
    })
  );
};

const WHITESPACE = /\s+/;

export const menuScore = (text: string, search: string) => {
  const haystack = text.toLowerCase();
  const matches = search
    .toLowerCase()
    .split(WHITESPACE)
    .every((word) => haystack.includes(word));
  return matches ? 1 : 0;
};

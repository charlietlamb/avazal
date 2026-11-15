import type {
  SmartLabel,
  SmartLabelId,
  StoredTab,
} from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import type { UseQueryResult } from "@tanstack/react-query";
import { hintOf } from "@/keyboard/keyboard-store";
import { shortcutOf } from "@/keyboard/shortcuts";
import type { CommandId } from "@/mail/commands/keymap";
import { MOVE_TARGETS, TABS } from "@/mail/inbox/tabs";
import { LISTED_VIEWS, type MailView, viewTitle } from "@/mail/state/mail-view";
import { threadSender, threadSubject } from "@/mail/threads/thread-row-text";
import { threadTabOf } from "@/mail/threads/thread-tab";
import type { ThreadTab } from "@/tabs/store/tab-schema";

export type ActionIcon =
  | "compose"
  | "done"
  | "forward"
  | "label"
  | "move"
  | "read"
  | "view";

type MenuEffect =
  | { readonly kind: "command"; readonly id: CommandId }
  | { readonly kind: "move"; readonly tab: StoredTab }
  | { readonly kind: "label"; readonly id: SmartLabelId };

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
  readonly tab: ThreadTab;
  readonly threadId: string;
  readonly view: MailView;
}

export interface ViewThreads {
  readonly page: InboxPage | undefined;
  readonly view: MailView;
}

const MAIL_COMMANDS: readonly (readonly [CommandId, ActionIcon])[] = [
  ["compose.open", "compose"],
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
    label: shortcutOf(id).label,
    hint: hintOf(id, mod),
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
  ...MAIL_COMMANDS.map(commandItem(mod)),
  ...labels.map(labelItem),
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
          subject: threadSubject(thread),
          tab: threadTabOf(thread),
          meta: `${threadSender(thread)} · ${viewTitle(view, null)}`,
        },
      ];
    })
  );
};

export const toViewThreads = (
  results: readonly UseQueryResult<InboxPage>[]
): readonly ViewThreads[] =>
  LISTED_VIEWS.map((view, index) => ({ view, page: results[index]?.data }));

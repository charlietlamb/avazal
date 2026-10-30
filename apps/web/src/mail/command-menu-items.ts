import type { InboxPage } from "@avazal/schema/mail";
import type {
  SmartLabel,
  SmartLabelId,
  StoredTab,
} from "@avazal/schema/mail-ai";
import { keyGlyphs, type ModKey } from "@avazal/ui/lib/key-glyphs";
import type { UseQueryResult } from "@tanstack/react-query";
import { senderName } from "@/mail/addresses";
import { type CommandId, keysFor, labelFor } from "@/mail/keymap";
import { type MailView, viewTitle } from "@/mail/mail-view";
import { MOVE_TARGETS, TAB_ORDER, TABS } from "@/mail/tabs";
import type { ThreadTab } from "@/tabs/tab-model";

export type ActionIcon =
  | "compose"
  | "done"
  | "forward"
  | "label"
  | "move"
  | "read"
  | "shortcuts"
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
  ["help.toggle", "shortcuts"],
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
          subject: thread.subject || "(no subject)",
          tab: {
            id: thread.id,
            subject: thread.subject,
            from: thread.from,
            fromEmail: thread.fromEmail,
          },
          meta: `${senderName(thread.from, thread.fromEmail)} · ${viewTitle(view, null)}`,
        },
      ];
    })
  );
};

export const SEARCHED_VIEWS: readonly MailView[] = [
  ...TAB_ORDER.map((tab) => ({ tab })),
  { folder: "drafts" },
];

export const toViewThreads = (
  results: readonly UseQueryResult<InboxPage>[]
): readonly ViewThreads[] =>
  SEARCHED_VIEWS.map((view, index) => ({ view, page: results[index]?.data }));

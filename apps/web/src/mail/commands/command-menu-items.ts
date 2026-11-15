import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import type { UseQueryResult } from "@tanstack/react-query";
import { hintOf } from "@/keyboard/keyboard-store";
import { shortcutOf } from "@/keyboard/shortcuts";
import type { CommandId } from "@/mail/commands/keymap";
import { LISTED_VIEWS, type MailView, viewTitle } from "@/mail/state/mail-view";
import { threadSender, threadSubject } from "@/mail/threads/thread-row-text";
import { threadTabOf } from "@/mail/threads/thread-tab";
import type { ThreadTab } from "@/tabs/store/tab-schema";

export type ActionIcon = "compose" | "done" | "forward" | "read" | "view";

export interface ActionItem {
  readonly hint: string | null;
  readonly icon: ActionIcon;
  readonly id: CommandId;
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
  ["go.updates", "view"],
  ["go.other", "view"],
  ["go.drafts", "view"],
  ["go.scheduled", "view"],
];

const commandItem =
  (mod: ModKey) =>
  ([id, icon]: readonly [CommandId, ActionIcon]): ActionItem => ({
    id,
    label: shortcutOf(id).label,
    hint: hintOf(id, mod),
    icon,
  });

export interface MenuThread {
  readonly unread: boolean;
}

const threadActions = (thread: MenuThread, mod: ModKey) => [
  commandItem(mod)(["thread.done", "done"]),
  commandItem(mod)([thread.unread ? "thread.read" : "thread.unread", "read"]),
  commandItem(mod)(["thread.forward", "forward"]),
];

export const menuActions = ({
  thread,
  mod,
}: {
  readonly thread: MenuThread | null;
  readonly mod: ModKey;
}): readonly ActionItem[] => [
  ...(thread ? threadActions(thread, mod) : []),
  ...MAIL_COMMANDS.map(commandItem(mod)),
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
          meta: `${threadSender(thread)} · ${viewTitle(view)}`,
        },
      ];
    })
  );
};

export const toViewThreads = (
  results: readonly UseQueryResult<InboxPage>[]
): readonly ViewThreads[] =>
  LISTED_VIEWS.map((view, index) => ({ view, page: results[index]?.data }));

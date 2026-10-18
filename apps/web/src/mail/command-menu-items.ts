import type { Contact, Thread, ThreadId } from "@avazal/schema/mail";
import type { DateTime } from "effect";
import { type CommandId, keyGlyphs, keysFor, labelFor } from "@/mail/keymap";
import { laterReminders } from "@/mail/remind-options";
import { summarize } from "@/mail/thread-summary";
import type { ViewId } from "@/mail/views";

export type ActionIcon =
  | "remind"
  | "done"
  | "compose"
  | "shortcuts"
  | "theme"
  | "settings"
  | "waiting"
  | "updates";

type MenuEffect =
  | { readonly kind: "command"; readonly id: CommandId }
  | { readonly kind: "remind"; readonly at: DateTime.Utc };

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
  readonly threadId: ThreadId;
  readonly view: ViewId;
}

export interface ViewThreads {
  readonly threads: readonly Thread[];
  readonly view: ViewId;
}

const GLOBAL_COMMANDS: readonly (readonly [CommandId, ActionIcon])[] = [
  ["compose.open", "compose"],
  ["help.toggle", "shortcuts"],
  ["theme.toggle", "theme"],
  ["settings.open", "settings"],
  ["go.waiting", "waiting"],
  ["go.updates", "updates"],
];

const commandItem = (id: CommandId, icon: ActionIcon): ActionItem => ({
  key: id,
  label: labelFor(id),
  hint: keyGlyphs(keysFor(id)).join(" "),
  icon,
  effect: { kind: "command", id },
});

const threadActions = (now: DateTime.Utc): readonly ActionItem[] => [
  commandItem("thread.remind", "remind"),
  ...laterReminders(now).map(
    (option): ActionItem => ({
      key: option.label,
      label: option.label,
      hint: null,
      icon: "remind",
      effect: { kind: "remind", at: option.at },
    })
  ),
  commandItem("thread.done", "done"),
];

export const menuActions = ({
  threadOpen,
  now,
}: {
  readonly threadOpen: boolean;
  readonly now: DateTime.Utc;
}): readonly ActionItem[] => [
  ...(threadOpen ? threadActions(now) : []),
  ...GLOBAL_COMMANDS.map(([id, icon]) => commandItem(id, icon)),
];

export const menuThreads = (
  groups: readonly ViewThreads[],
  self: Contact,
  now: DateTime.Utc
): readonly ThreadItem[] => {
  const entries = groups.flatMap(({ view, threads }) =>
    threads.map((thread) => ({ view, thread }))
  );
  return entries
    .filter(
      (entry, index) =>
        entries.findIndex((other) => other.thread.id === entry.thread.id) ===
        index
    )
    .map(({ view, thread }) => ({
      key: thread.id,
      threadId: thread.id,
      view,
      subject: thread.subject,
      meta: summarize(thread, self, now).meta,
    }));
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

import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail/ai";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { ACTION_ICONS } from "@/components/mail/commands/command-menu-icons";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import { menuActions } from "@/mail/commands/command-menu-items";
import { useRunCommand } from "@/mail/commands/use-run-command";
import { type ListEntry, threadTarget } from "@/mail/list/list-entries";
import { useMailRoute } from "@/mail/state/mail-route";
import { useMailUiSelect } from "@/mail/state/use-mail-ui";

const targetRow = (
  id: string | null,
  detail: ThreadDetail | null,
  threads: readonly ThreadRow[]
) =>
  detail?.thread.id === id
    ? detail.thread
    : (threads.find((thread) => thread.id === id) ?? null);

export function useMailCommandSource({
  detail,
  entries,
  threads,
}: {
  readonly detail: ThreadDetail | null;
  readonly entries: readonly ListEntry[];
  readonly threads: readonly ThreadRow[];
}) {
  const open = useCommandMenuWanted();
  const cursor = useMailUiSelect((state) => (open ? state.cursor : null));
  const run = useRunCommand();
  const mod = useMetaKeyLabel();
  const { threadId } = useMailRoute();
  const target = targetRow(
    threadTarget(entries, threadId, cursor),
    detail,
    threads
  );

  useCommandSource({
    app: "mail",
    scope: "space",
    build: () => [
      {
        heading: "Actions",
        items: menuActions({ thread: target, mod }).map((action) =>
          commandItem({
            key: `action:${action.id}`,
            label: action.label,
            hint: action.hint,
            icon: <CommandMenuIcon icon={ACTION_ICONS[action.icon]} />,
            onSelect: () => run(action.id),
          })
        ),
      },
    ],
  });
}

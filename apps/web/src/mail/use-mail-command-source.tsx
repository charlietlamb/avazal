import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/command-sources";
import { ACTION_ICONS } from "@/components/mail/command-menu-icons";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import { type ActionItem, menuActions } from "@/mail/command-menu-items";
import { type ListEntry, threadTarget } from "@/mail/list-entries";
import { useOptionalMailActions } from "@/mail/mail-actions";
import { useMailNavigate } from "@/mail/mail-navigation";
import { useMailRoute } from "@/mail/mail-route";
import { useMailUiSelect } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";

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
  labels,
  threads,
}: {
  readonly detail: ThreadDetail | null;
  readonly entries: readonly ListEntry[];
  readonly labels: readonly SmartLabel[];
  readonly threads: readonly ThreadRow[];
}) {
  const open = useCommandMenuWanted();
  const cursor = useMailUiSelect((state) => (open ? state.cursor : null));
  const run = useRunCommand();
  const navigate = useMailNavigate();
  const mod = useMetaKeyLabel();
  const mailActions = useOptionalMailActions();
  const { threadId } = useMailRoute();
  const target = targetRow(
    threadTarget(entries, threadId, cursor),
    detail,
    threads
  );

  const runAction = ({ effect }: ActionItem) => {
    switch (effect.kind) {
      case "command":
        run(effect.id);
        return;
      case "move":
        if (target) {
          mailActions?.setOverride(target, { _tag: "Move", tab: effect.tab });
        }
        return;
      default:
        navigate({ label: effect.id });
    }
  };

  useCommandSource({
    app: "mail",
    scope: "space",
    build: () => [
      {
        heading: "Actions",
        items: menuActions({ thread: target, labels, mod }).map((action) =>
          commandItem({
            key: `action:${action.key}`,
            label: action.label,
            hint: action.hint,
            icon: <CommandMenuIcon icon={ACTION_ICONS[action.icon]} />,
            onSelect: () => runAction(action),
          })
        ),
      },
    ],
  });
}

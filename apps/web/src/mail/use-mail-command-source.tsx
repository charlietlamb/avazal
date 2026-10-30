import type { InboxPage } from "@avazal/schema/mail";
import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { type UseQueryResult, useQueries } from "@tanstack/react-query";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/command-sources";
import { threadKey } from "@/command-menu/recent-place-key";
import { ACTION_ICONS } from "@/components/mail/command-menu-icons";
import { MenuMailGlyph } from "@/components/shell/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import {
  type ActionItem,
  menuActions,
  menuThreads,
  type ThreadItem,
  type ViewThreads,
} from "@/mail/command-menu-items";
import { type ListEntry, threadTarget } from "@/mail/list-entries";
import { useOptionalMailActions } from "@/mail/mail-actions";
import { useMailNavigate } from "@/mail/mail-navigation";
import { inboxQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/mail-route";
import type { MailView } from "@/mail/mail-view";
import { TAB_ORDER } from "@/mail/tabs";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";

const SEARCHED_VIEWS: readonly MailView[] = [
  ...TAB_ORDER.map((tab) => ({ tab })),
  { folder: "drafts" },
];

const toViewThreads = (
  results: readonly UseQueryResult<InboxPage>[]
): readonly ViewThreads[] =>
  SEARCHED_VIEWS.map((view, index) => ({ view, page: results[index]?.data }));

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
  const dispatch = useMailUiDispatch();
  const run = useRunCommand();
  const navigate = useMailNavigate();
  const mod = useMetaKeyLabel();
  const mailActions = useOptionalMailActions();
  const { threadId } = useMailRoute();
  const views = useQueries({
    queries: SEARCHED_VIEWS.map((view) => ({
      ...inboxQuery(view),
      enabled: open,
    })),
    combine: toViewThreads,
  });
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

  const openThread = (item: ThreadItem) => {
    dispatch({ type: "cursor", id: item.threadId });
    navigate(item.view, { thread: item.threadId });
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
      {
        heading: "Threads",
        kind: "places",
        shown: "searching",
        items: menuThreads(views).map((thread) =>
          commandItem({
            key: threadKey(thread.key),
            label: thread.subject,
            hint: thread.meta,
            icon: <CommandMenuIcon icon={MenuMailGlyph} />,
            onSelect: () => openThread(thread),
            tab: thread.tab,
          })
        ),
      },
    ],
  });
}

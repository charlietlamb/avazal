import type { InboxPage } from "@avazal/schema/mail";
import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { type UseQueryResult, useQueries } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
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

export function useCommandMenu({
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
  const open = useMailUiSelect((state) => state.overlay === "menu");
  const cursor = useMailUiSelect((state) =>
    state.overlay === "menu" ? state.cursor : null
  );
  const dispatch = useMailUiDispatch();
  const run = useRunCommand();
  const navigate = useMailNavigate();
  const navigateTo = useNavigate();
  const mod = useMetaKeyLabel();
  const mailActions = useOptionalMailActions();
  const { threadId } = useMailRoute();
  const groups = useQueries({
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

  const close = () => dispatch({ type: "overlay", overlay: "none" });

  const runAction = ({ effect }: ActionItem) => {
    close();
    switch (effect.kind) {
      case "command":
        run(effect.id);
        return;
      case "move":
        if (target) {
          mailActions?.setOverride(target, { _tag: "Move", tab: effect.tab });
        }
        return;
      case "settings":
        navigateTo({ to: effect.to });
        return;
      default:
        navigate({ label: effect.id });
    }
  };

  const openThread = (item: ThreadItem) => {
    close();
    dispatch({ type: "cursor", id: item.threadId });
    navigate(item.view, { thread: item.threadId });
  };

  return {
    open,
    close,
    actions: open ? menuActions({ thread: target, labels, mod }) : [],
    threads: open ? menuThreads(groups) : [],
    runAction,
    openThread,
  };
}

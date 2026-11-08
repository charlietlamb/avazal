import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MailCommandSource } from "@/components/mail/commands/mail-command-source";
import { MailCommandsProvider } from "@/components/mail/commands/mail-commands-provider";
import { ShortcutsSheet } from "@/components/mail/commands/shortcuts-sheet";
import {
  MailFrame,
  type MailFrameProps,
} from "@/components/mail/message/content/mail-frame";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { composeListQuery, scheduledQuery } from "@/mail/data/mail-queries";
import { rowEntries } from "@/mail/list/list-entries";
import { orderedRows } from "@/mail/list/list-items";
import type { InboxState, MailActions } from "@/mail/state/mail-state";
import { isInFolder, isScheduledView } from "@/mail/state/mail-view";
import { MailActionsProvider } from "@/mail/threads/mail-actions";

interface MailScreenProps
  extends Omit<MailFrameProps, "composeDrafts" | "scheduled"> {
  readonly actions: MailActions;
  readonly children?: ReactNode;
}

export function MailScreen({ actions, children, ...frame }: MailScreenProps) {
  const { thread, threadId, view } = frame;
  const inDrafts = isInFolder(view, "drafts");
  const composeList = useQuery(composeListQuery(inDrafts));
  const composeDrafts = inDrafts ? (composeList.data ?? []) : [];
  const inbox: InboxState =
    inDrafts && composeList.isError
      ? { status: "error", error: composeList.error }
      : frame.inbox;
  const page = inbox.status === "ready" ? inbox.page : null;
  const detail = thread.status === "ready" ? thread.detail : null;
  const scheduled = useQuery(scheduledQuery()).data ?? null;
  const threads = page?.threads ?? [];
  const entries = rowEntries(
    isScheduledView(view)
      ? orderedRows(view, [], [], scheduled ?? [])
      : orderedRows(view, threads, composeDrafts, [])
  );
  const openRow =
    threads.find((row) => row.id === threadId) ?? detail?.thread ?? null;
  return (
    <MailActionsProvider actions={actions}>
      <MailUiProvider>
        <AppSidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <MailCommandsProvider
            detail={detail}
            entries={entries}
            openUnread={openRow?.unread ?? false}
          >
            <MailFrame
              {...frame}
              composeDrafts={composeDrafts}
              inbox={inbox}
              scheduled={scheduled}
            />
            <MailCommandSource
              detail={detail}
              entries={entries}
              labels={page?.labels ?? []}
              threads={threads}
            />
            <ShortcutsSheet />
            {children}
          </MailCommandsProvider>
        </AppSidebarProvider>
      </MailUiProvider>
    </MailActionsProvider>
  );
}

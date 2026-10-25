import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MailCommandSource } from "@/components/mail/mail-command-source";
import { MailCommandsProvider } from "@/components/mail/mail-commands-provider";
import { MailFrame, type MailFrameProps } from "@/components/mail/mail-frame";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { ShortcutsSheet } from "@/components/mail/shortcuts-sheet";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { rowEntries } from "@/mail/list-entries";
import { orderedRows } from "@/mail/list-items";
import { MailActionsProvider } from "@/mail/mail-actions";
import { composeListQuery, scheduledQuery } from "@/mail/mail-queries";
import type { InboxState, MailActions } from "@/mail/mail-state";
import { isInFolder, isScheduledView } from "@/mail/mail-view";

export interface MailScreenProps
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

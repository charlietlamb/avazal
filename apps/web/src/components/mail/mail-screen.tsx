import type { Tab } from "@avazal/schema/mail-ai";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import type { CSSProperties } from "react";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailTopBar } from "@/components/mail/mail-top-bar";
import { ReaderPane } from "@/components/mail/reader-pane";
import { ThreadListPane } from "@/components/mail/thread-list-pane";
import { MailActionsProvider } from "@/mail/mail-actions";
import type { InboxState, MailActions, ThreadState } from "@/mail/mail-state";
import { useMailShortcuts } from "@/mail/use-mail-shortcuts";

const SIDEBAR_STYLE = { "--sidebar-width": "232px" } as CSSProperties;

export interface MailScreenProps {
  readonly actions: MailActions;
  readonly inbox: InboxState;
  readonly now: Date;
  readonly tab: Tab;
  readonly thread: ThreadState;
  readonly threadId: string | null;
  readonly userName: string | null;
}

export function MailScreen({
  actions,
  inbox,
  now,
  tab,
  thread,
  threadId,
  userName,
}: MailScreenProps) {
  const page = inbox.status === "ready" ? inbox.page : null;
  useMailShortcuts({ threads: page?.threads ?? [], threadId });
  return (
    <MailActionsProvider actions={actions}>
      <SidebarProvider
        className="h-svh min-h-0 bg-background text-xs"
        style={SIDEBAR_STYLE}
      >
        <MailSidebar counts={page?.counts ?? null} userName={userName} />
        <div className="flex min-w-0 flex-1 flex-col pr-2 pb-2 md:peer-data-[state=collapsed]:pl-2">
          <MailTopBar
            mailboxes={page?.mailboxes ?? null}
            subject={
              thread.status === "ready" ? thread.detail.thread.subject : null
            }
            tab={tab}
          />
          <main className="flex min-h-0 flex-1 overflow-clip rounded-xl bg-panel shadow-panel">
            <ThreadListPane
              inbox={inbox}
              now={now}
              selectedId={threadId}
              tab={tab}
            />
            <section className="flex min-w-0 flex-1 flex-col">
              <ReaderPane now={now} page={page} tab={tab} thread={thread} />
            </section>
          </main>
        </div>
      </SidebarProvider>
    </MailActionsProvider>
  );
}

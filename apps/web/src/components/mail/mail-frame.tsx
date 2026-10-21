import type { ComposeDraft } from "@avazal/schema/mail-ai";
import type { OutboxId } from "@avazal/schema/outbox";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { useQueryClient } from "@tanstack/react-query";
import { ComposePane } from "@/components/mail/compose-pane";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { ReaderPane } from "@/components/mail/reader-pane";
import type { SidebarUserInfo } from "@/components/mail/sidebar-user";
import { SyncStatus } from "@/components/mail/sync-status";
import { TabChipMenu } from "@/components/mail/tab-chip-menu";
import { ThreadListPane } from "@/components/mail/thread-list-pane";
import { AppPanel } from "@/components/shell/app-panel";
import { AppTabBar } from "@/components/shell/app-tab-bar";
import { HomeTab } from "@/components/shell/home-tab";
import { ViewMeta } from "@/components/shell/view-meta";
import { inboxQuery } from "@/mail/mail-queries";
import type { ComposeTarget } from "@/mail/mail-search";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import { type MailView, viewLabel } from "@/mail/mail-view";
import { useRememberThread } from "@/mail/use-remember-thread";

const ALL_VIEW = { tab: "all" } as const;

const openRow = (thread: ThreadState) => {
  if (thread.status === "ready") {
    return thread.detail.thread;
  }
  return thread.status === "loading" ? thread.row : null;
};

export interface MailFrameProps {
  readonly compose: ComposeTarget | null;
  readonly composeDrafts: readonly ComposeDraft[];
  readonly inbox: InboxState;
  readonly now: Date;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly sendId: OutboxId | null;
  readonly thread: ThreadState;
  readonly threadId: string | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView;
}

export function MailFrame({
  compose,
  composeDrafts,
  inbox,
  now,
  scheduled,
  sendId,
  thread,
  threadId,
  user,
  view,
}: MailFrameProps) {
  const queryClient = useQueryClient();
  const page = inbox.status === "ready" ? inbox.page : null;
  const countsPage =
    page ?? queryClient.getQueryData(inboxQuery(ALL_VIEW).queryKey) ?? null;
  const label = viewLabel(view, page?.labels ?? []);
  const readerOpen = compose !== null || threadId !== null || sendId !== null;
  useRememberThread(openRow(thread) ?? null);
  return (
    <>
      <MailSidebar now={now} page={countsPage} user={user} view={view} />
      <AppPanel
        bar={
          <AppTabBar
            activeId={threadId}
            end={
              <>
                {page === null ? null : (
                  <SyncStatus mailboxes={page.mailboxes} />
                )}
                {thread.status === "ready" ? (
                  <TabChipMenu detail={thread.detail} />
                ) : (
                  <ViewMeta
                    page={countsPage}
                    scheduled={scheduled}
                    view={view}
                  />
                )}
              </>
            }
            home={<HomeTab active={!readerOpen} view={view} />}
          />
        }
      >
        {readerOpen ? (
          <section className="flex min-w-0 flex-1 flex-col">
            {compose === null ? (
              <ReaderPane
                composeCount={composeDrafts.length}
                label={label}
                now={now}
                page={page}
                scheduled={scheduled}
                sendId={sendId}
                thread={thread}
                view={view}
              />
            ) : (
              <ComposePane compose={compose} />
            )}
          </section>
        ) : (
          <ThreadListPane
            composeDrafts={composeDrafts}
            countsPage={countsPage}
            inbox={inbox}
            label={label}
            now={now}
            scheduled={scheduled}
            selectedId={null}
            view={view}
          />
        )}
      </AppPanel>
    </>
  );
}

import type { ComposeDraft } from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { PanelToaster } from "@avazal/ui/components/toast/sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ComposePane } from "@/components/mail/compose/compose-pane";
import { ThreadListPane } from "@/components/mail/list/thread-list-pane";
import { ReaderPane } from "@/components/mail/reader/reader-pane";
import { ThreadMoreMenu } from "@/components/mail/reader/thread/thread-more-menu";
import { MailTabBar } from "@/components/mail/shell/mail-tab-bar";
import { MailSidebar } from "@/components/mail/sidebar/mail-sidebar";
import { SyncStatus } from "@/components/mail/sidebar/sync-status";
import { TabChipMenu } from "@/components/mail/tabs/tab-chip-menu";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { ViewMeta } from "@/components/shell/view-meta";
import { inboxQuery } from "@/mail/data/mail-queries";
import type { ComposeTarget } from "@/mail/data/mail-search";
import { sectionOf } from "@/mail/inbox/section-tabs";
import type { InboxState, ThreadState } from "@/mail/state/mail-state";
import { type MailView, viewLabel, viewTitle } from "@/mail/state/mail-view";
import { useMailTabs } from "@/mail/state/use-mail-tabs";
import { MAIL_HOME_TAB } from "@/tabs/store/tab-schema";

const ALL_VIEW = { tab: "all" } as const;

const openRow = (thread: ThreadState) => {
  if (thread.status === "ready") {
    return thread.detail.thread;
  }
  return thread.status === "loading" || thread.status === "error"
    ? thread.row
    : null;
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
  const section = sectionOf(view);
  useMailTabs({ readerOpen, row: openRow(thread) ?? null, section });
  const activeId = readerOpen ? threadId : (section ?? MAIL_HOME_TAB.id);
  const openSend = scheduled?.find((send) => send.id === sendId) ?? null;
  return (
    <>
      <MailSidebar now={now} page={countsPage} user={user} view={view} />
      <AppPanel
        bar={
          <MailTabBar
            activeId={activeId}
            composing={compose !== null}
            end={
              <>
                {page === null ? null : (
                  <SyncStatus mailboxes={page.mailboxes} />
                )}
                <div className="flex w-32 justify-end">
                  {openRow(thread) === null ? (
                    <ViewMeta
                      page={countsPage}
                      scheduled={scheduled}
                      view={view}
                    />
                  ) : (
                    <TabChipMenu
                      detail={thread.status === "ready" ? thread.detail : null}
                      row={openRow(thread)}
                    />
                  )}
                </div>
              </>
            }
            more={
              thread.status === "ready" ? (
                <ThreadMoreMenu
                  detail={thread.detail}
                  labels={countsPage?.labels ?? []}
                />
              ) : undefined
            }
            section={section}
            send={
              openSend === null || user === null
                ? null
                : {
                    ownerEmail: user.email,
                    ownerName: user.name,
                    subject: openSend.subject,
                  }
            }
          />
        }
        overlay={<PanelToaster />}
      >
        {readerOpen ? (
          <section className="flex min-w-0 flex-1 flex-col">
            {compose === null ? (
              <ReaderPane
                composeDrafts={composeDrafts}
                label={label}
                now={now}
                page={page}
                scheduled={scheduled}
                sendId={sendId}
                thread={thread}
                view={view}
              />
            ) : (
              <ComposePane
                backLabel={viewTitle(view, label)}
                compose={compose}
                sender={user}
              />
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
            view={view}
          />
        )}
      </AppPanel>
    </>
  );
}

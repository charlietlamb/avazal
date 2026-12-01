import type { ComposeDraft } from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { ComposePane } from "@/components/mail/compose/compose-pane";
import { ThreadListPane } from "@/components/mail/list/thread-list-pane";
import { ReaderPane } from "@/components/mail/reader/reader-pane";
import { MailTabBar } from "@/components/mail/shell/mail-tab-bar";
import { MailSidebar } from "@/components/mail/sidebar/mail-sidebar";
import { SyncStatus } from "@/components/mail/sidebar/sync-status";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import type { ComposeTarget } from "@/mail/data/mail-search";
import { useSidebarPage } from "@/mail/data/use-sidebar-page";
import { sectionOf } from "@/mail/inbox/section-tabs";
import type { InboxState, ThreadState } from "@/mail/state/mail-state";
import { type MailView, viewTitle } from "@/mail/state/mail-view";
import { useMailTabs } from "@/mail/state/use-mail-tabs";
import { MAIL_HOME_TAB } from "@/tabs/store/tab-schema";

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
  const page = inbox.status === "ready" ? inbox.page : null;
  const countsPage = useSidebarPage(page, view);
  const readerOpen = compose !== null || threadId !== null || sendId !== null;
  const section = sectionOf(view);
  const row = openRow(thread);
  useMailTabs({ readerOpen, row, section });
  const activeId = readerOpen ? threadId : (section ?? MAIL_HOME_TAB.id);
  const openSend = scheduled?.find((send) => send.id === sendId) ?? null;
  return (
    <>
      <MailSidebar
        now={now}
        page={countsPage}
        scheduled={scheduled?.length ?? null}
        user={user}
        view={view}
      />
      <AppPanel
        bar={
          <MailTabBar
            activeId={activeId}
            composing={compose !== null}
            end={
              page === null ? null : <SyncStatus mailboxes={page.mailboxes} />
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
      >
        {readerOpen ? (
          <section className="flex min-w-0 flex-1 flex-col">
            {compose === null ? (
              <ReaderPane
                composeDrafts={composeDrafts}
                now={now}
                page={page}
                scheduled={scheduled}
                sendId={sendId}
                thread={thread}
                view={view}
              />
            ) : (
              <ComposePane
                backLabel={viewTitle(view)}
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
            now={now}
            scheduled={scheduled}
            view={view}
          />
        )}
      </AppPanel>
    </>
  );
}

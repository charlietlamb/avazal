import type { ComposeDraft } from "@avazal/schema/mail-ai";
import type { OutboxId } from "@avazal/schema/outbox";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { cn } from "@avazal/ui/lib/utils";
import { ComposePane } from "@/components/mail/compose-pane";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailTopBar } from "@/components/mail/mail-top-bar";
import { ReaderPane } from "@/components/mail/reader-pane";
import type { SidebarUserInfo } from "@/components/mail/sidebar-user";
import { ThreadListPane } from "@/components/mail/thread-list-pane";
import type { ComposeTarget } from "@/mail/mail-search";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import { type MailView, viewLabel } from "@/mail/mail-view";
import { useMailUiSelect } from "@/mail/use-mail-ui";

const readerSubject = (compose: ComposeTarget | null, thread: ThreadState) => {
  if (compose !== null) {
    return "New message";
  }
  if (thread.status === "loading") {
    return thread.row?.subject ?? null;
  }
  return thread.status === "ready" ? thread.detail.thread.subject : null;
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
  const listCollapsed = useMailUiSelect((state) => state.listCollapsed);
  const page = inbox.status === "ready" ? inbox.page : null;
  const label = viewLabel(view, page?.labels ?? []);
  const readerOpen = compose !== null || threadId !== null || sendId !== null;
  return (
    <>
      <MailSidebar page={page} user={user} view={view} />
      <div className="flex min-w-0 flex-1 flex-col pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2">
        <MailTopBar
          label={label}
          mailboxes={page?.mailboxes ?? null}
          subject={readerSubject(compose, thread)}
          view={view}
        />
        <main className="panel-edge flex min-h-0 flex-1 overflow-clip rounded-[12px] bg-panel shadow-panel">
          {listCollapsed ? null : (
            <ThreadListPane
              composeDrafts={composeDrafts}
              inbox={inbox}
              label={label}
              now={now}
              readerOpen={readerOpen}
              scheduled={scheduled}
              selectedId={
                compose === "new" ? null : (compose ?? threadId ?? sendId)
              }
              view={view}
            />
          )}
          <section
            className={cn(
              "flex min-w-0 flex-1 flex-col",
              !(readerOpen || listCollapsed) && "max-md:hidden"
            )}
          >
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
        </main>
      </div>
    </>
  );
}

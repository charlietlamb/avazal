import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailTopBar } from "@/components/mail/mail-top-bar";
import { ReaderPane } from "@/components/mail/reader-pane";
import { ThreadListPane } from "@/components/mail/thread-list-pane";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import { type MailView, viewLabel } from "@/mail/mail-view";
import { useMailUi } from "@/mail/use-mail-ui";

export interface MailFrameProps {
  readonly inbox: InboxState;
  readonly now: Date;
  readonly thread: ThreadState;
  readonly threadId: string | null;
  readonly userName: string | null;
  readonly view: MailView;
}

export function MailFrame({
  inbox,
  now,
  thread,
  threadId,
  userName,
  view,
}: MailFrameProps) {
  const { state } = useMailUi();
  const page = inbox.status === "ready" ? inbox.page : null;
  const label = viewLabel(view, page?.labels ?? []);
  return (
    <>
      <MailSidebar page={page} userName={userName} view={view} />
      <div className="flex min-w-0 flex-1 flex-col pr-2 pb-2 md:peer-data-[state=collapsed]:pl-2">
        <MailTopBar
          label={label}
          mailboxes={page?.mailboxes ?? null}
          subject={
            thread.status === "ready" ? thread.detail.thread.subject : null
          }
          view={view}
        />
        <main className="flex min-h-0 flex-1 overflow-clip rounded-xl bg-panel shadow-panel">
          {state.listCollapsed ? null : (
            <ThreadListPane
              cursor={state.cursor}
              inbox={inbox}
              label={label}
              now={now}
              selectedId={threadId}
              view={view}
            />
          )}
          <section className="flex min-w-0 flex-1 flex-col">
            <ReaderPane
              label={label}
              now={now}
              page={page}
              thread={thread}
              view={view}
            />
          </section>
        </main>
      </div>
    </>
  );
}

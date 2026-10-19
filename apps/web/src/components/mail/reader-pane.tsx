import type { InboxPage } from "@avazal/schema/mail";
import type { SmartLabel } from "@avazal/schema/mail-ai";
import type { OutboxId } from "@avazal/schema/outbox";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { EmptyReader } from "@/components/mail/empty-reader";
import { ReaderNotice } from "@/components/mail/reader-notice";
import { ReaderSkeleton } from "@/components/mail/reader-skeleton";
import { RetryMessage } from "@/components/mail/retry-message";
import { ScheduledReader } from "@/components/mail/scheduled-reader";
import { ThreadReader } from "@/components/mail/thread-reader";
import type { ThreadState } from "@/mail/mail-state";
import { isScheduledView, type MailView, viewKey } from "@/mail/mail-view";
import { viewIntro } from "@/mail/reader-intro";
import { seedDetail } from "@/mail/thread-seed";

export function ReaderPane({
  composeCount,
  label,
  now,
  page,
  scheduled,
  sendId,
  thread,
  view,
}: {
  readonly composeCount: number;
  readonly label: SmartLabel | null;
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly sendId: OutboxId | null;
  readonly thread: ThreadState;
  readonly view: MailView;
}) {
  if (isScheduledView(view) && thread.status === "closed") {
    const send = scheduled?.find((candidate) => candidate.id === sendId);
    if (send) {
      return <ScheduledReader send={send} />;
    }
    if (sendId !== null && scheduled !== null) {
      return (
        <ReaderNotice>
          This send already went out or was cancelled.
        </ReaderNotice>
      );
    }
    return (
      <EmptyReader intro={viewIntro(view, label, page, scheduled?.length)} />
    );
  }
  switch (thread.status) {
    case "closed":
      return (
        <EmptyReader
          intro={viewIntro(view, label, page, composeCount)}
          key={viewKey(view)}
        />
      );
    case "loading":
      return thread.row ? (
        <ThreadReader
          detail={seedDetail(thread.row)}
          labels={page?.labels ?? []}
          loading
          now={now}
          ownerEmail={null}
          threads={page?.threads ?? []}
        />
      ) : (
        <ReaderSkeleton />
      );
    case "missing":
      return <ReaderNotice>This thread is no longer here.</ReaderNotice>;
    case "error":
      return (
        <ReaderNotice>
          <RetryMessage error={thread.error} subject="this thread" />
        </ReaderNotice>
      );
    default:
      return (
        <ThreadReader
          detail={thread.detail}
          labels={page?.labels ?? []}
          loading={false}
          now={now}
          ownerEmail={
            page?.mailboxes.find(
              (mailbox) => mailbox.id === thread.detail.thread.accountId
            )?.email ?? null
          }
          threads={page?.threads ?? []}
        />
      );
  }
}

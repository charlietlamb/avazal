import type { InboxPage } from "@avazal/schema/mail";
import type { SmartLabel } from "@avazal/schema/mail-ai";
import { EmptyReader } from "@/components/mail/empty-reader";
import { ReaderNotice } from "@/components/mail/reader-notice";
import { ReaderSkeleton } from "@/components/mail/reader-skeleton";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadReader } from "@/components/mail/thread-reader";
import type { ThreadState } from "@/mail/mail-state";
import type { MailView } from "@/mail/mail-view";
import { viewIntro } from "@/mail/reader-intro";

export function ReaderPane({
  composeCount,
  label,
  now,
  page,
  thread,
  view,
}: {
  readonly composeCount: number;
  readonly label: SmartLabel | null;
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly thread: ThreadState;
  readonly view: MailView;
}) {
  switch (thread.status) {
    case "closed":
      return <EmptyReader intro={viewIntro(view, label, page, composeCount)} />;
    case "loading":
      return <ReaderSkeleton />;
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

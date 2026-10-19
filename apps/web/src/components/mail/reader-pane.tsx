import type { InboxPage } from "@avazal/schema/mail";
import type { Tab } from "@avazal/schema/mail-ai";
import { EmptyReader } from "@/components/mail/empty-reader";
import { ReaderNotice } from "@/components/mail/reader-notice";
import { ReaderSkeleton } from "@/components/mail/reader-skeleton";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadReader } from "@/components/mail/thread-reader";
import type { ThreadState } from "@/mail/mail-state";

export function ReaderPane({
  now,
  page,
  tab,
  thread,
}: {
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly tab: Tab;
  readonly thread: ThreadState;
}) {
  switch (thread.status) {
    case "closed":
      return (
        <EmptyReader
          counts={page?.mailboxes.length ? page.counts : null}
          tab={tab}
        />
      );
    case "loading":
      return <ReaderSkeleton />;
    case "missing":
      return <ReaderNotice>This thread is no longer here.</ReaderNotice>;
    case "error":
      return (
        <ReaderNotice>
          <RetryMessage message="Couldn't load this thread." />
        </ReaderNotice>
      );
    default:
      return (
        <ThreadReader
          detail={thread.detail}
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

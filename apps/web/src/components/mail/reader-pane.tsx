import type { ComposeDraft, SmartLabel } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { EmptyReader } from "@/components/mail/empty-reader";
import { ReaderNotice } from "@/components/mail/reader-notice";
import { ReaderSkeleton } from "@/components/mail/reader-skeleton";
import { ScheduledReader } from "@/components/mail/scheduled-reader";
import { ThreadErrorReader } from "@/components/mail/thread-error-reader";
import { ThreadReader } from "@/components/mail/thread-reader";
import type { ThreadState } from "@/mail/mail-state";
import {
  isScheduledView,
  type MailView,
  viewKey,
  viewTitle,
} from "@/mail/mail-view";
import { viewIntro } from "@/mail/reader-intro";
import { readerPosition } from "@/mail/reader-position";
import { seedDetail } from "@/mail/thread-seed";

const mailboxEmail = (page: InboxPage | null, accountId: string | null) =>
  page?.mailboxes.find((mailbox) => mailbox.id === accountId)?.email ?? null;

export function ReaderPane({
  composeDrafts,
  label,
  now,
  page,
  scheduled,
  sendId,
  thread,
  view,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly label: SmartLabel | null;
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly sendId: OutboxId | null;
  readonly thread: ThreadState;
  readonly view: MailView;
}) {
  const backLabel = viewTitle(view, label);
  const positionOf = (id: string | null) =>
    readerPosition({
      drafts: composeDrafts,
      id,
      now,
      sends: scheduled ?? [],
      threads: page?.threads ?? [],
      view,
    });
  if (isScheduledView(view) && thread.status === "closed") {
    const send = scheduled?.find((candidate) => candidate.id === sendId);
    if (send) {
      return (
        <ScheduledReader
          backLabel={backLabel}
          key={send.id}
          now={now}
          position={positionOf(send.id)}
          send={send}
        />
      );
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
          intro={viewIntro(view, label, page, composeDrafts.length)}
          key={viewKey(view)}
        />
      );
    case "loading":
      return thread.row ? (
        <ThreadReader
          backLabel={backLabel}
          detail={seedDetail(thread.row)}
          loading
          now={now}
          ownerEmail={null}
          position={positionOf(thread.row.id)}
        />
      ) : (
        <ReaderSkeleton backLabel={backLabel} />
      );
    case "missing":
      return <ReaderNotice>This thread is no longer here.</ReaderNotice>;
    case "error":
      return (
        <ThreadErrorReader
          account={mailboxEmail(page, thread.row?.accountId ?? null)}
          backLabel={backLabel}
          error={thread.error}
          position={positionOf(thread.row?.id ?? null)}
          row={thread.row}
        />
      );
    default:
      return (
        <ThreadReader
          backLabel={backLabel}
          detail={thread.detail}
          loading={false}
          now={now}
          ownerEmail={mailboxEmail(page, thread.detail.thread.accountId)}
          position={positionOf(thread.detail.thread.id)}
        />
      );
  }
}

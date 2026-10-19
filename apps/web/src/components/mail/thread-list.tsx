import type { InboxPage } from "@avazal/schema/mail";
import type { SmartLabelId } from "@avazal/schema/mail-ai";
import { ConnectPrompt } from "@/components/mail/connect-prompt";
import { MailboxNotices } from "@/components/mail/mailbox-notices";
import { ThreadRow } from "@/components/mail/thread-row";
import { appliedLabels } from "@/mail/thread-labels";

export function ThreadList({
  cursor,
  empty,
  page,
  now,
  selectedId,
  viewLabelId,
}: {
  readonly cursor: string | null;
  readonly empty: string;
  readonly page: InboxPage;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly viewLabelId: SmartLabelId | null;
}) {
  if (page.mailboxes.length === 0) {
    return <ConnectPrompt />;
  }
  return (
    <>
      <MailboxNotices mailboxes={page.mailboxes} />
      {page.threads.length === 0 ? (
        <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
          {empty}
        </p>
      ) : null}
      {page.threads.map((thread) => (
        <ThreadRow
          focused={thread.id === (selectedId ?? cursor)}
          key={thread.id}
          labels={appliedLabels(thread.labels, page.labels).filter(
            (label) => label.id !== viewLabelId
          )}
          now={now}
          selected={thread.id === selectedId}
          thread={thread}
        />
      ))}
    </>
  );
}

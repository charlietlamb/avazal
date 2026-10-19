import type { InboxPage } from "@avazal/schema/mail";
import type { ComposeDraft, SmartLabelId } from "@avazal/schema/mail-ai";
import { ComposeDraftRow } from "@/components/mail/compose-draft-row";
import { ConnectPrompt } from "@/components/mail/connect-prompt";
import { MailboxNotices } from "@/components/mail/mailbox-notices";
import { ThreadRow } from "@/components/mail/thread-row";
import { appliedLabels } from "@/mail/thread-labels";

export function ThreadList({
  composeDrafts,
  cursor,
  empty,
  page,
  now,
  selectedId,
  viewLabelId,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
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
  const highlighted = selectedId ?? cursor;
  return (
    <>
      <MailboxNotices mailboxes={page.mailboxes} />
      {page.threads.length + composeDrafts.length === 0 ? (
        <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
          {empty}
        </p>
      ) : null}
      <ul aria-label="Threads" className="flex flex-col">
        {composeDrafts.map((draft) => (
          <ComposeDraftRow
            draft={draft}
            focused={draft.id === highlighted}
            key={draft.id}
            now={now}
            selected={draft.id === selectedId}
          />
        ))}
        {page.threads.map((thread) => (
          <ThreadRow
            focused={thread.id === highlighted}
            key={thread.id}
            labels={appliedLabels(thread.labels, page.labels).filter(
              (label) => label.id !== viewLabelId
            )}
            now={now}
            selected={thread.id === selectedId}
            thread={thread}
          />
        ))}
      </ul>
    </>
  );
}

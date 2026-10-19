import type { InboxPage } from "@avazal/schema/mail";
import type { Tab } from "@avazal/schema/mail-ai";
import { ConnectPrompt } from "@/components/mail/connect-prompt";
import { MailboxNotices } from "@/components/mail/mailbox-notices";
import { ThreadRow } from "@/components/mail/thread-row";
import { TABS } from "@/mail/tabs";

export function ThreadList({
  page,
  now,
  selectedId,
  tab,
}: {
  readonly page: InboxPage;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly tab: Tab;
}) {
  if (page.mailboxes.length === 0) {
    return <ConnectPrompt />;
  }
  return (
    <>
      <MailboxNotices mailboxes={page.mailboxes} />
      {page.threads.length === 0 ? (
        <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
          {TABS[tab].empty}
        </p>
      ) : null}
      {page.threads.map((thread) => (
        <ThreadRow
          key={thread.id}
          now={now}
          selected={thread.id === selectedId}
          thread={thread}
        />
      ))}
    </>
  );
}

import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { MailboxStrip } from "@/components/mail/list/mailbox-strip";
import { SyncStrip } from "@/components/mail/list/sync-strip";
import {
  firstSync,
  isDegraded,
  isReauthRequired,
} from "@/mail/data/mailbox-status";

const statusStrip = (mailboxes: readonly InboxMailbox[]) => {
  const lost = mailboxes.find(isReauthRequired);
  if (lost !== undefined) {
    return <MailboxStrip lost mailbox={lost} />;
  }
  const delayed = mailboxes.find(isDegraded);
  if (delayed !== undefined) {
    return <MailboxStrip lost={false} mailbox={delayed} />;
  }
  const phase = firstSync(mailboxes);
  return phase === null ? null : (
    <SyncStrip mailboxes={mailboxes} phase={phase} />
  );
};

export function ListStatus({
  mailboxes,
}: {
  readonly mailboxes: readonly InboxMailbox[];
}) {
  const strip = statusStrip(mailboxes);
  return strip === null ? null : (
    <div className="relative z-10 -mb-1 px-2 pt-2">{strip}</div>
  );
}

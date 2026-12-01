import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { ReconnectStrip } from "@/components/mail/list/reconnect-strip";
import { SyncStrip } from "@/components/mail/list/sync-strip";
import { firstSync, isReauthRequired } from "@/mail/data/mailbox-status";

const statusStrip = (mailboxes: readonly InboxMailbox[]) => {
  const lost = mailboxes.find(isReauthRequired);
  if (lost !== undefined) {
    return <ReconnectStrip mailbox={lost} />;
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

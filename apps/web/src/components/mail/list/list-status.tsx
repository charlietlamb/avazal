import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { ReconnectStrip } from "@/components/mail/list/reconnect-strip";
import { SyncStrip } from "@/components/mail/list/sync-strip";
import { firstSync, isReauthRequired } from "@/mail/data/mailbox-status";

export function ListStatus({
  mailboxes,
}: {
  readonly mailboxes: readonly InboxMailbox[];
}) {
  const lost = mailboxes.find(isReauthRequired);
  const phase = firstSync(mailboxes);
  if (lost === undefined && phase === null) {
    return null;
  }
  return (
    <div className="relative z-10 -mb-1 px-2 pt-2">
      {lost === undefined ? (
        phase && <SyncStrip mailboxes={mailboxes} phase={phase} />
      ) : (
        <ReconnectStrip mailbox={lost} />
      )}
    </div>
  );
}

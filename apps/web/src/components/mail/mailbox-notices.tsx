import type { InboxMailbox } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { ConnectError } from "@/components/mail/connect-error";
import { useMailActions } from "@/mail/mail-actions";
import { statusView } from "@/mail/mailbox-status";

export function MailboxNotices({
  mailboxes,
}: {
  readonly mailboxes: readonly InboxMailbox[];
}) {
  const { connect } = useMailActions();
  const reconnecting = mailboxes.some(
    (mailbox) => statusView(mailbox.status)?.needsReconnect
  );
  return (
    <>
      {mailboxes.map((mailbox) => {
        const view = statusView(mailbox.status);
        return view ? (
          <div
            className="mx-1.5 mb-1.5 flex items-center justify-between gap-3 rounded-md bg-selected px-3 py-2"
            data-mailbox={mailbox.id}
            key={mailbox.id}
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-[13px] text-ink leading-4">
                {view.label}
              </span>
              <span className="truncate text-ink-faint text-xs leading-4">
                {mailbox.email ?? "Gmail"}
              </span>
            </span>
            {view.needsReconnect ? (
              <Button onClick={connect} size="mail-sm" variant="brand">
                Reconnect
              </Button>
            ) : null}
          </div>
        ) : null;
      })}
      {reconnecting ? <ConnectError className="mx-1.5 mb-1.5 px-3" /> : null}
    </>
  );
}

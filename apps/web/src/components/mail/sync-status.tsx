import type { InboxMailbox } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { ConnectError } from "@/components/mail/connect-error";
import { useMailActions } from "@/mail/mail-actions";
import { type SyncTone, syncStatus } from "@/mail/mailbox-status";

const DOTS: Record<SyncTone, string> = {
  quiet: "bg-ink-faint",
  progress: "bg-unread",
  warning: "bg-warning",
  error: "bg-label-red",
};

export function SyncStatus({
  mailboxes,
}: {
  readonly mailboxes: readonly InboxMailbox[];
}) {
  const { connect } = useMailActions();
  const status = syncStatus(mailboxes);
  return (
    <div
      aria-live="polite"
      className="flex min-w-0 shrink-0 items-center gap-2"
      role="status"
    >
      {status ? (
        <>
          <span
            className={cn("size-1.5 shrink-0 rounded-full", DOTS[status.tone])}
          />
          <span className="truncate text-ink-muted text-xs leading-4">
            {status.label}
          </span>
          {status.needsReconnect ? (
            <>
              <Button
                className="h-[22px] rounded-[5px] px-2 font-medium text-brand-text"
                onClick={connect}
                size="mail-sm"
                variant="line"
              >
                Reconnect
              </Button>
              <ConnectError />
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

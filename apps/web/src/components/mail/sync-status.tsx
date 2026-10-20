import type { InboxMailbox } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { useMailActions } from "@/mail/mail-actions";
import { type SyncTone, syncStatus } from "@/mail/mailbox-status";
import { useRejectionNotice } from "@/mail/use-rejection-notice";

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
  const { notice, acknowledge } = useRejectionNotice();
  const status = syncStatus(mailboxes, notice);
  return (
    <div
      aria-live="polite"
      className="flex min-w-0 shrink items-center gap-2"
      role="status"
    >
      {status ? (
        <>
          <span
            className={cn("size-1.5 shrink-0 rounded-full", DOTS[status.tone])}
          />
          <span className="truncate text-ink-muted text-xs tabular-nums leading-4 max-sm:hidden">
            {status.label}
          </span>
          {status.href ? (
            <Button
              className="h-[22px] rounded-[5px] px-2 font-medium"
              nativeButton={false}
              onClick={acknowledge}
              render={<Link to={status.href} />}
              size="mail-sm"
              variant="line"
            >
              Review
            </Button>
          ) : null}
          {status.needsReconnect ? (
            <Button
              className="h-[22px] rounded-[5px] px-2 font-medium text-brand-text"
              onClick={connect}
              size="mail-sm"
              variant="line"
            >
              Reconnect
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

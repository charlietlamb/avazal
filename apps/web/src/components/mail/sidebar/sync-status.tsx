import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { cn } from "@avazal/ui/lib/utils";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { ProgressRing } from "@/components/mail/sending/progress-ring";
import { type SyncTone, syncStatus } from "@/mail/data/mailbox-status";
import { useRejectionNotice } from "@/mail/sending/use-rejection-notice";
import { useMailActions } from "@/mail/threads/mail-actions";

const ICONS: Record<SyncTone, string | null> = {
  quiet: null,
  progress: null,
  warning: "text-warning",
  error: "text-destructive",
};

const ACTION =
  "shrink-0 font-medium text-ink-secondary underline-offset-2 outline-none hover:text-ink hover:underline focus-visible:underline";

export function SyncStatus({
  mailboxes,
}: {
  readonly mailboxes: readonly InboxMailbox[];
}) {
  const { connect } = useMailActions();
  const { notice, acknowledge } = useRejectionNotice();
  const status = syncStatus(mailboxes, notice);
  const icon = status ? ICONS[status.tone] : null;
  return (
    <div
      aria-live="polite"
      className={
        status
          ? "flex min-w-24 @max-3xl/titlebar:max-w-28"
          : "flex min-w-0 shrink"
      }
      role="status"
      title={status?.label}
    >
      {status ? (
        <div
          className="flex h-7 min-w-0 items-center gap-2 rounded-md bg-tab px-2.5 text-xs leading-4"
          data-design="sync-status"
        >
          {icon === null ? (
            <ProgressRing
              progress={status.progress}
              quiet={status.tone === "quiet"}
            />
          ) : (
            <WarningCircleIcon
              className={cn("size-3.5 shrink-0", icon)}
              weight="bold"
            />
          )}
          <span className="@max-3xl/titlebar:sr-only truncate font-medium text-ink-secondary">
            {status.label}
          </span>
          {status.detail ? (
            <span className="@max-3xl/titlebar:sr-only text-ink-faint tabular-nums">
              {status.detail}
            </span>
          ) : null}
          {status.href || status.needsReconnect ? (
            <span aria-hidden="true" className="h-3 w-px bg-border" />
          ) : null}
          {status.href ? (
            <Link className={ACTION} onClick={acknowledge} to={status.href}>
              Review
            </Link>
          ) : null}
          {status.needsReconnect ? (
            <button className={ACTION} onClick={connect} type="button">
              Reconnect
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

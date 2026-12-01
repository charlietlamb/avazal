import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { WarningIcon } from "@phosphor-icons/react";
import { useMailActions } from "@/mail/threads/mail-actions";

export function MailboxStrip({
  lost,
  mailbox,
}: {
  readonly lost: boolean;
  readonly mailbox: InboxMailbox;
}) {
  const { connect } = useMailActions();
  const address = mailbox.email ?? "Gmail";
  return (
    <div
      className="flex h-11 items-center gap-2.5 rounded-lg bg-tab pr-1.5 pl-2 ring-[0.5px] ring-tab-edge ring-inset"
      data-design="mailbox-strip"
      role={lost ? "alert" : "status"}
    >
      <WarningIcon
        aria-hidden
        className={cn(
          "size-4 shrink-0",
          lost ? "text-destructive" : "text-ink-muted"
        )}
        weight="fill"
      />
      <span className="min-w-0 truncate font-medium text-ink text-label leading-4.5">
        {lost ? `${address} stopped syncing` : "Sync delayed"}
      </span>
      <span className="min-w-0 truncate text-ink-muted text-label leading-4.5">
        {lost
          ? "Google needs you to sign in again."
          : `${address} is slow to respond. Avazal keeps retrying.`}
      </span>
      {lost ? (
        <Button
          className="ml-auto"
          onClick={connect}
          size="mail"
          variant="default"
        >
          Reconnect
        </Button>
      ) : null}
    </div>
  );
}

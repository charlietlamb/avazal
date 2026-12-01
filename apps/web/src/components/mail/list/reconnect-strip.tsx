import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { Button } from "@avazal/ui/components/buttons/button";
import { WarningIcon } from "@phosphor-icons/react";
import { useMailActions } from "@/mail/threads/mail-actions";

export function ReconnectStrip({
  mailbox,
}: {
  readonly mailbox: InboxMailbox;
}) {
  const { connect } = useMailActions();
  return (
    <div
      className="flex h-11 items-center gap-2.5 rounded-lg bg-tab pr-1.5 pl-2 ring-[0.5px] ring-tab-edge ring-inset"
      data-design="reconnect-strip"
      role="alert"
    >
      <WarningIcon
        aria-hidden
        className="size-4 shrink-0 text-destructive"
        weight="fill"
      />
      <span className="min-w-0 truncate font-medium text-ink text-label leading-4.5">
        {mailbox.email ?? "Gmail"} stopped syncing
      </span>
      <span className="min-w-0 truncate text-ink-muted text-label leading-4.5">
        Google needs you to sign in again.
      </span>
      <Button
        className="ml-auto"
        onClick={connect}
        size="mail"
        variant="default"
      >
        Reconnect
      </Button>
    </div>
  );
}

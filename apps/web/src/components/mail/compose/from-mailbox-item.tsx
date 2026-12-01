import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { isReauthRequired } from "@/mail/data/mailbox-status";

export function FromMailboxItem({
  current,
  mailbox,
  onReconnect,
  onSelect,
}: {
  readonly current: boolean;
  readonly mailbox: InboxMailbox;
  readonly onReconnect: () => void;
  readonly onSelect: () => void;
}) {
  const address = mailbox.email ?? "Mailbox";
  const lost = isReauthRequired(mailbox);
  return (
    <DropdownMenuItem
      className="h-8 gap-2 data-highlighted:bg-chip"
      onClick={lost ? onReconnect : onSelect}
    >
      <ContactAvatar
        className={cn("rounded-sm", lost && "opacity-50")}
        email={address}
        name={address}
        size={16}
      />
      <span
        className={cn(
          "min-w-0 flex-1 truncate font-medium text-ink leading-4.5",
          lost && "text-ink-faint"
        )}
      >
        {address}
      </span>
      {lost ? (
        <span
          className={buttonVariants({
            size: "compact-xs",
            variant: "hairline",
          })}
        >
          Reconnect
        </span>
      ) : null}
      {current && !lost ? (
        <CheckIcon className="size-3.5 text-ink" weight="bold" />
      ) : null}
    </DropdownMenuItem>
  );
}

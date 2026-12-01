import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { WarningIcon } from "@phosphor-icons/react";
import { MailNavItem } from "@/components/mail/sidebar/mail-nav-item";
import { MailboxTile } from "@/components/mail/sidebar/mailbox-tile";
import { isReauthRequired } from "@/mail/data/mailbox-status";

const labelTone = (mailbox: InboxMailbox, lost: boolean) => {
  if (lost) {
    return "font-medium text-ink-muted";
  }
  return mailbox.needsReply > 0 ? "font-semibold text-ink" : undefined;
};

export function MailboxRow({
  active,
  mailbox,
}: {
  readonly active: boolean;
  readonly mailbox: InboxMailbox;
}) {
  const address = mailbox.email ?? "Mailbox";
  const lost = isReauthRequired(mailbox);
  return (
    <MailNavItem
      active={active}
      className={labelTone(mailbox, lost)}
      count={lost ? undefined : mailbox.needsReply}
      design="nav-mailbox"
      go={
        active
          ? { tab: "needs_reply" }
          : { tab: "needs_reply", mailbox: mailbox.id }
      }
      icon={<MailboxTile address={address} className="size-3.5" />}
      trailing={
        lost ? (
          <SidebarItem.Slot className="w-4.5 justify-center" variant="count">
            <WarningIcon
              aria-label="Needs reconnecting"
              className="size-3.5 text-destructive"
              weight="fill"
            />
          </SidebarItem.Slot>
        ) : undefined
      }
    >
      {address}
    </MailNavItem>
  );
}

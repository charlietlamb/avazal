import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { MailNavItem } from "@/components/mail/sidebar/mail-nav-item";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function MailboxRow({
  active,
  mailbox,
}: {
  readonly active: boolean;
  readonly mailbox: InboxMailbox;
}) {
  const address = mailbox.email ?? "Mailbox";
  return (
    <MailNavItem
      active={active}
      className={mailbox.needsReply > 0 ? "font-semibold text-ink" : undefined}
      count={mailbox.needsReply}
      design="nav-mailbox"
      go={
        active
          ? { tab: "needs_reply" }
          : { tab: "needs_reply", mailbox: mailbox.id }
      }
      icon={
        <ContactAvatar
          className="size-3.5 rounded-tile font-semibold text-[8px] leading-2.5"
          email={address}
          name={address}
          size={16}
        />
      }
    >
      {address}
    </MailNavItem>
  );
}

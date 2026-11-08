import type {
  ContactId,
  ContactSummary,
} from "@avazal/schema/contacts/contacts";
import { Badge } from "@avazal/ui/components/badge/badge";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { MailLink } from "@/components/mail/shell/mail-link";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { personTime } from "@/mail/mail-time";
import type { SidebarPerson as Person } from "@/mail/sidebar-people";

export function SidebarPerson({
  contact,
  now,
  onOpenContact,
  person,
}: {
  readonly contact: ContactSummary | null;
  readonly now: Date;
  readonly onOpenContact: (contactId: ContactId) => void;
  readonly person: Person;
}) {
  const [newest] = person.threads;
  const unread = person.unread > 0;
  return (
    <SidebarItem>
      <SidebarItem.Button
        className={unread ? "font-strong text-ink" : "font-book text-ink-muted"}
        data-design="person"
        render={<MailLink go={{ thread: newest?.id }} />}
      >
        <ContactAvatar
          className="rounded-xs"
          email={person.email}
          image={contact?.photoUrl}
          name={person.name}
          size={16}
        />
        <SidebarItem.Label>{person.name}</SidebarItem.Label>
        {unread ? <Badge variant="tally">{person.unread}</Badge> : null}
        <SidebarItem.Slot variant="time">
          {personTime(person.latestAt, now)}
        </SidebarItem.Slot>
      </SidebarItem.Button>
      {contact ? (
        <button
          aria-label={`Open contact card for ${person.name}`}
          className="absolute inset-y-1 left-1 w-6 rounded-sm outline-none hover:shadow-line focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={() => onOpenContact(contact.id)}
          type="button"
        />
      ) : null}
    </SidebarItem>
  );
}

import type { ContactId, ContactSummary } from "@avazal/schema/contacts";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailLink } from "@/components/mail/mail-link";
import { SidebarCount } from "@/components/mail/sidebar-count";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";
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
    <SidebarMenuItem>
      <SidebarMenuButton
        className={cn(
          SIDEBAR_ITEM,
          unread ? "font-[560] text-ink" : "font-[450] text-ink-muted"
        )}
        data-design="person"
        render={<MailLink go={{ thread: newest?.id }} />}
      >
        <ContactAvatar
          className="rounded-[3px]"
          email={person.email}
          image={contact?.photoUrl}
          name={person.name}
          size="xs"
        />
        <span className="flex-1 truncate">{person.name}</span>
        {unread ? <SidebarCount count={person.unread} strong /> : null}
        <span className="w-7 shrink-0 text-right font-normal text-[11px] text-ink-faint tabular-nums leading-[14px]">
          {personTime(person.latestAt, now)}
        </span>
      </SidebarMenuButton>
      {contact ? (
        <button
          aria-label={`Open contact card for ${person.name}`}
          className="absolute inset-y-1 left-1 w-6 rounded-sm outline-none hover:shadow-[inset_0_0_0_1px_var(--ring-line)] focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={() => onOpenContact(contact.id)}
          type="button"
        />
      ) : null}
    </SidebarMenuItem>
  );
}

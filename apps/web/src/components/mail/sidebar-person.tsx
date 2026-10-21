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
import { SidebarThread } from "@/components/mail/sidebar-thread";
import { listTime } from "@/mail/mail-time";
import type { SidebarPerson as Person } from "@/mail/sidebar-people";

export function SidebarPerson({
  contact,
  expanded,
  now,
  onOpenContact,
  person,
  threadId,
}: {
  readonly contact: ContactSummary | null;
  readonly expanded: boolean;
  readonly now: Date;
  readonly onOpenContact: (contactId: ContactId) => void;
  readonly person: Person;
  readonly threadId: string | null;
}) {
  const [newest] = person.threads;
  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton
          className={cn(SIDEBAR_ITEM, person.unread > 0 && "text-ink")}
          isActive={expanded && threadId === null}
          render={<MailLink go={{ thread: newest?.id }} />}
        >
          <ContactAvatar
            className="rounded-[3px]"
            email={person.email}
            image={contact?.photoUrl}
            name={person.name}
            size="xs"
          />
          <span
            className={cn(
              "flex-1 truncate",
              person.unread > 0 && "font-semibold"
            )}
          >
            {person.name}
          </span>
          {person.unread > 0 ? (
            <SidebarCount count={person.unread} strong />
          ) : null}
          <span className="min-w-7 shrink-0 text-right text-[11px] text-ink-faint tabular-nums leading-[14px]">
            {listTime(person.latestAt, now)}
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
      {expanded
        ? person.threads.map((thread) => (
            <SidebarThread
              active={thread.id === threadId}
              key={thread.id}
              now={now}
              thread={thread}
            />
          ))
        : null}
    </>
  );
}

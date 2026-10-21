import type { ContactId, ContactSummary } from "@avazal/schema/contacts";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SidebarPerson } from "@/components/mail/sidebar-person";
import { ContactCard } from "@/contacts/contact-card";
import { contactsListQuery } from "@/contacts/contacts-api";
import { inboxQuery } from "@/mail/mail-queries";
import { groupPeople } from "@/mail/sidebar-people";

const NEEDS_REPLY = { tab: "needs_reply" } as const;
const NO_CONTACTS: readonly ContactSummary[] = [];

const contactsByEmail = (contacts: readonly ContactSummary[]) =>
  new Map(contacts.map((contact) => [contact.email.toLowerCase(), contact]));

export function SidebarPeople({ now }: { readonly now: Date }) {
  const threads = useQuery(inboxQuery(NEEDS_REPLY)).data?.threads ?? [];
  const contacts = useQuery(contactsListQuery).data ?? NO_CONTACTS;
  const [openContact, setOpenContact] = useState<ContactId | null>(null);
  const people = groupPeople(threads);
  const byEmail = contactsByEmail(contacts);
  if (people.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="People"
      className="flex flex-col gap-px px-2 pt-2.5"
      data-design="people"
    >
      <p className="flex h-7 items-center px-2 font-medium text-ink-faint text-xs leading-4">
        People
      </p>
      <SidebarMenu>
        {people.map((person) => (
          <SidebarPerson
            contact={byEmail.get(person.email) ?? null}
            key={person.email}
            now={now}
            onOpenContact={setOpenContact}
            person={person}
          />
        ))}
      </SidebarMenu>
      <ContactCard
        contactId={openContact}
        onClose={() => setOpenContact(null)}
      />
    </section>
  );
}

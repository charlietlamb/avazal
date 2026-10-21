import type { ContactId } from "@avazal/schema/contacts";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { ContactCard } from "@/contacts/contact-card";
import { contactsListQuery } from "@/contacts/contacts-api";

const SIDEBAR_PEOPLE = 8;

export function PeopleSection() {
  const { data } = useQuery(contactsListQuery);
  const [openId, setOpenId] = useState<ContactId | null>(null);
  if (!data) {
    return null;
  }
  return (
    <div className="flex flex-col gap-px">
      <p className="px-2 pb-1.5 text-ink-faint text-xs leading-4">People</p>
      {data.length === 0 ? (
        <p className="px-2 text-ink-faint text-xs leading-4">
          People you write to or meet show up here.
        </p>
      ) : null}
      <SidebarMenu>
        {data.slice(0, SIDEBAR_PEOPLE).map((person) => (
          <SidebarMenuItem key={person.id}>
            <SidebarMenuButton
              className="h-[30px] gap-[9px] rounded-sm px-2 text-[13px] text-ink-secondary leading-4 data-active:font-medium data-active:text-ink"
              isActive={person.id === openId}
              onClick={() => setOpenId(person.id)}
            >
              <span className="flex w-[15px] shrink-0 justify-center">
                <ContactAvatar
                  email={person.email}
                  image={person.photoUrl}
                  name={person.name}
                  size="xs"
                />
              </span>
              <span className="flex-1 truncate">{person.name}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
      <ContactCard contactId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

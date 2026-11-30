import {
  type ContactDetail,
  ContactId,
} from "@avazal/schema/contacts/contacts";
import { Button } from "@avazal/ui/components/buttons/button";
import { SidePanel } from "@avazal/ui/components/side-panel/side-panel";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { contactTarget } from "@/access/share-targets";
import { ShareAccess } from "@/components/access/share/share-access";
import { MailLink } from "@/components/mail/shell/mail-link";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { contactFacts, contactRole } from "@/contacts/contact-facts";
import { useUpdateContact } from "@/contacts/contacts-mutations";
import { contactDetailQuery } from "@/contacts/contacts-queries";
import { listTime } from "@/mail/mail-time";

const PLACEHOLDER: ContactDetail = {
  id: ContactId.make("cnt_placeholder"),
  name: "Contact name",
  email: "person@example.com",
  photoUrl: null,
  company: "Company",
  title: "Title",
  strength: "none",
  pinned: false,
  lastInteractionAt: null,
  emails: ["person@example.com"],
  typicalReplyHours: 24,
  lastEmailedAt: null,
  lastMetAt: null,
  nextMeetingAt: null,
  threads: [],
  meetings: [],
};

export function ContactCard({
  contactId,
  onClose,
}: {
  readonly contactId: ContactId | null;
  readonly onClose: () => void;
}) {
  return (
    <SidePanel onClose={onClose} open={contactId !== null}>
      <SidePanel.Header>
        <SidePanel.Title>Contact</SidePanel.Title>
        <SidePanel.Close label="Close contact" />
      </SidePanel.Header>
      <SidePanel.Description>
        What you know about this person
      </SidePanel.Description>
      {contactId ? (
        <ContactCardBody contactId={contactId} onClose={onClose} />
      ) : null}
    </SidePanel>
  );
}

function ContactCardBody({
  contactId,
  onClose,
}: {
  readonly contactId: ContactId;
  readonly onClose: () => void;
}) {
  const { data } = useQuery(contactDetailQuery(contactId));
  const update = useUpdateContact();
  const [now] = useState(() => new Date());
  const contact = data ?? PLACEHOLDER;
  const role = contactRole(contact);
  return (
    <SkeletonScope loading={!data}>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <div className="flex items-start gap-3">
          <ContactAvatar
            email={contact.email}
            image={contact.photoUrl}
            name={contact.name}
            size={40}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate font-medium text-ink text-title leading-5">
              {contact.name}
            </p>
            {role ? (
              <p className="truncate text-ink-secondary text-label leading-4">
                {role}
              </p>
            ) : null}
            <p className="truncate text-ink-faint text-xs leading-4">
              {contact.email}
            </p>
          </div>
        </div>
        <div className="-my-2">
          <ShareAccess target={contactTarget({ ...contact, id: contactId })} />
        </div>
        <ul className="flex flex-col gap-1.5 text-ink-body text-label leading-4">
          {contactFacts(contact, now).map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Button
            onClick={() =>
              update.mutate({
                contactId,
                patch: { pinned: !contact.pinned },
              })
            }
            size="mail-sm"
            variant="line"
          >
            {contact.pinned ? "Unpin" : "Pin"}
          </Button>
          <Button
            onClick={() => {
              update.mutate({ contactId, patch: { hidden: true } });
              onClose();
            }}
            size="mail-sm"
            variant="quiet"
          >
            Hide
          </Button>
        </div>
        {contact.threads.length > 0 ? (
          <div className="flex flex-col gap-px">
            <p className="pb-1.5 text-ink-faint text-xs leading-4">
              Recent threads
            </p>
            {contact.threads.map((thread) => (
              <MailLink
                className="-mx-2 flex h-7.5 items-center gap-3 rounded-sm px-2 text-ink-secondary text-label leading-4 outline-none hover:bg-selected/60 focus-visible:ring-2 focus-visible:ring-ring/40"
                go={{ thread: thread.id }}
                key={thread.id}
                onClick={onClose}
              >
                <span className="flex-1 truncate">{thread.subject}</span>
                <span className="shrink-0 text-ink-faint text-xs tabular-nums">
                  {listTime(thread.lastMessageAt, now)}
                </span>
              </MailLink>
            ))}
          </div>
        ) : null}
      </div>
    </SkeletonScope>
  );
}

import { type ContactDetail, ContactId } from "@avazal/schema/contacts";
import { Button } from "@avazal/ui/components/button";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@avazal/ui/components/ui/sheet";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { SCRIM_BACKDROP } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { MailLink } from "@/components/mail/mail-link";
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
    <Sheet
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={contactId !== null}
    >
      <SheetContent
        className={cn(
          "gap-0 border-0 bg-raised shadow-menu motion-reduce:transition-opacity sm:data-[side=right]:w-90 sm:data-[side=right]:rounded-panel sm:data-[side=right]:border-0",
          SCRIM_BACKDROP
        )}
        showCloseButton={false}
        side="right"
      >
        <header className="flex h-12 shrink-0 items-center justify-between border-border border-b pr-3 pl-5">
          <SheetTitle className="font-medium text-ink text-label leading-4">
            Contact
          </SheetTitle>
          <button
            aria-label="Close contact"
            className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={onClose}
            type="button"
          >
            <Kbd>esc</Kbd>
          </button>
        </header>
        <SheetDescription className="sr-only">
          What you know about this person
        </SheetDescription>
        {contactId ? (
          <ContactCardBody contactId={contactId} onClose={onClose} />
        ) : null}
      </SheetContent>
    </Sheet>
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

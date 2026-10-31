import type { Attendee } from "@avazal/schema/calendar";
import { Avatar } from "@avazal/ui/components/avatar";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, CheckIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { guestName, guestSummary } from "@/calendar/event-details";
import { ContactAvatar } from "@/contacts/contact-avatar";

const STACKED = 3;

function GuestStatus({ attendee }: { readonly attendee: Attendee }) {
  if (attendee.responseStatus === "accepted") {
    return (
      <CheckIcon
        aria-label="Going"
        className="size-3.5 shrink-0 text-success"
        weight="bold"
      />
    );
  }
  const label = {
    declined: "Not going",
    tentative: "Maybe",
    needsAction: "Awaiting",
  }[attendee.responseStatus];
  return <span className="shrink-0 text-ink-faint text-xs">{label}</span>;
}

export function EventGuests({
  attendees,
}: {
  readonly attendees: readonly Attendee[];
}) {
  const [open, setOpen] = useState(false);
  if (attendees.length === 0) {
    return null;
  }
  const summary = guestSummary(attendees);
  return (
    <section className="flex flex-col gap-1">
      <button
        aria-expanded={open}
        className="flex h-10 items-center gap-2.5 rounded-md bg-alpha-4 px-2.5 text-left outline-none hover:bg-alpha-8 focus-visible:ring-1 focus-visible:ring-brand-text"
        onClick={() => setOpen(!open)}
        type="button"
      >
        <Avatar.Stack>
          {attendees.slice(0, STACKED).map((attendee) => (
            <ContactAvatar
              email={attendee.email}
              key={attendee.email}
              name={guestName(attendee)}
            />
          ))}
        </Avatar.Stack>
        <span className="min-w-0 flex-1 truncate text-ink-body text-label">
          {summary.title}
          {summary.detail === "" ? null : (
            <span className="text-ink-faint"> · {summary.detail}</span>
          )}
        </span>
        <CaretRightIcon
          className={cn(
            "size-3 text-ink-subtle transition-transform",
            open && "rotate-90"
          )}
        />
      </button>
      {open ? (
        <ul className="flex flex-col py-1">
          {attendees.map((attendee) => (
            <li
              className="flex h-10 items-center gap-2.5 px-2.5"
              key={attendee.email}
            >
              <ContactAvatar
                email={attendee.email}
                name={guestName(attendee)}
                size={24}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-ink-body text-label leading-4">
                  {guestName(attendee)}
                  {attendee.self ? (
                    <span className="text-ink-faint"> (you)</span>
                  ) : null}
                </span>
                <span className="truncate text-ink-faint text-xs leading-4">
                  {attendee.organizer ? "Organizer" : attendee.email}
                </span>
              </span>
              <GuestStatus attendee={attendee} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

import type { ShareableRef } from "@avazal/schema/access/object-ref";
import type { CalendarEventDetail } from "@avazal/schema/calendar/api";
import type { ContactDetail } from "@avazal/schema/contacts/contacts";
import type { ThreadRow } from "@avazal/schema/mail/ai";
import {
  CalendarEventId,
  MailThreadId,
} from "@avazal/schema/refs/object-summary";
import { Schema } from "effect";
import type { SharePreview } from "@/components/access/share/share-preview";

export interface ShareTarget {
  readonly preview: SharePreview;
  readonly shareRef: ShareableRef;
}

const isThreadId = Schema.is(MailThreadId);
const isEventId = Schema.is(CalendarEventId);

const joined = (parts: readonly (string | null)[]) =>
  parts.filter((part) => part !== null && part !== "").join(" · ");

export const threadTarget = (thread: ThreadRow): ShareTarget | null =>
  isThreadId(thread.id)
    ? {
        shareRef: { _tag: "MailThread", id: thread.id },
        preview: {
          title: thread.subject,
          description: joined([thread.subject, thread.from]),
          snippet:
            thread.snippet === ""
              ? thread.from
              : `${thread.from}: ${thread.snippet}`,
        },
      }
    : null;

export const contactTarget = (contact: ContactDetail): ShareTarget => ({
  shareRef: { _tag: "Contact", id: contact.id },
  preview: {
    title: contact.name,
    description: joined([contact.name, contact.company]),
    snippet: "",
  },
});

export const eventTarget = (
  event: CalendarEventDetail,
  when: string
): ShareTarget | null =>
  isEventId(event.id)
    ? {
        shareRef: { _tag: "CalendarEvent", id: event.id },
        preview: {
          title: event.title,
          description: joined([event.title, when]),
          snippet: when,
        },
      }
    : null;

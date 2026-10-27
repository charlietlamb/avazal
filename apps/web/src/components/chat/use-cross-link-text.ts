import { browserTimeZone } from "@avazal/schema/zoned-time";
import { formatLocalDay } from "@avazal/ui/lib/format-date";
import { plural } from "@avazal/ui/lib/plural";
import { useQuery } from "@tanstack/react-query";
import { dayWindow } from "@/calendar/calendar-layout";
import { calendarEventsQuery } from "@/calendar/calendar-queries";
import { type CrossLink, eventWhen } from "@/chat/cross-link";
import { threadQuery } from "@/mail/mail-queries";

export type CrossLinkText =
  | {
      readonly kind: "loading";
      readonly label: string;
      readonly detail: string;
    }
  | {
      readonly kind: "shown";
      readonly label: string;
      readonly detail: string | null;
    };

export type MailLink = Extract<CrossLink, { readonly kind: "mail-thread" }>;
export type EventLink = Extract<CrossLink, { readonly kind: "calendar-event" }>;

export function useMailThreadText({ threadId }: MailLink): CrossLinkText {
  const query = useQuery(threadQuery(threadId));
  if (query.data !== undefined) {
    return {
      kind: "shown",
      label: query.data.thread.subject || "(no subject)",
      detail: plural(query.data.messages.length, "message"),
    };
  }
  return query.isError
    ? { kind: "shown", label: "Email thread", detail: null }
    : { kind: "loading", label: "Loading email thread", detail: "3 messages" };
}

export function useCalendarEventText({
  date,
  eventId,
}: EventLink): CrossLinkText {
  const timeZone = browserTimeZone();
  const query = useQuery(calendarEventsQuery(dayWindow(date, timeZone)));
  const event = query.data?.find((candidate) => candidate.id === eventId);
  if (event !== undefined) {
    return {
      kind: "shown",
      label: event.title || "(no title)",
      detail: eventWhen(event, timeZone),
    };
  }
  return query.isPending
    ? { kind: "loading", label: "Loading event", detail: "Thu 2:00 PM" }
    : {
        kind: "shown",
        label: "Event",
        detail: formatLocalDay(date, "EEE d MMM"),
      };
}

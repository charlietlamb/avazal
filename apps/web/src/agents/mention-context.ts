import type { CalendarEventDetail } from "@avazal/schema/calendar/api";
import type { EventTime } from "@avazal/schema/calendar/calendar";
import type { ThreadDetail } from "@avazal/schema/mail/ai";
import type { PaneSummary } from "@avazal/schema/refs/object-summary";
import type { QueryClient } from "@tanstack/react-query";
import { eventDetailQuery } from "@/calendar/calendar-queries";
import { documentQuery } from "@/documents/api/documents-queries";
import { threadQuery } from "@/mail/data/mail-queries";
import { type PickedObject, plainObjectText } from "@/objects/object-picker";

const lines = (...parts: readonly (string | null | false)[]) =>
  parts.filter((part) => typeof part === "string" && part !== "").join("\n");

const when = (time: EventTime) =>
  time._tag === "Timed"
    ? `${time.start.toISOString()} – ${time.end.toISOString()} (${time.timeZone})`
    : `${time.startDate} – ${time.endDate} (all day)`;

export const mailContext = ({ messages, thread }: ThreadDetail) =>
  lines(
    `Email thread: ${thread.subject}`,
    ...messages.map(
      (message) =>
        `\nFrom ${message.from} <${message.fromEmail}> to ${message.to} at ${message.sentAt.toISOString()}:\n${message.text.trim()}`
    )
  );

export const eventContext = (event: CalendarEventDetail) =>
  lines(
    `Calendar event: ${event.title}`,
    `When: ${when(event.time)}`,
    event.organizer !== null && `Organizer: ${event.organizer}`,
    event.attendees.length > 0 &&
      `Attendees: ${event.attendees.map((person) => person.name ?? person.email).join(", ")}`,
    event.meetingLink !== null && `Meeting link: ${event.meetingLink}`,
    event.description !== null && `\n${event.description.trim()}`
  );

const contextOf = async (
  client: QueryClient,
  summary: PaneSummary
): Promise<string> => {
  switch (summary._tag) {
    case "MailThread":
      return mailContext(await client.fetchQuery(threadQuery(summary.id)));
    case "CalendarEvent":
      return eventContext(
        await client.fetchQuery(eventDetailQuery(summary.id))
      );
    default: {
      const document = await client.fetchQuery(documentQuery(summary.id));
      return lines(`Document: ${summary.title}`, `\n${document.markdown}`);
    }
  }
};

export const mentionContext = (
  client: QueryClient,
  prompt: string,
  picked: readonly PickedObject[]
) =>
  Promise.all(
    picked
      .filter((object) => prompt.includes(plainObjectText(object)))
      .map(({ summary }) =>
        contextOf(client, summary).catch(() =>
          lines(`${summary.title}: ${summary.url}`, "(content unavailable)")
        )
      )
  ).then((sections) => sections.join("\n\n"));

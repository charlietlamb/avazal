import type {
  CalendarEventDetail,
  CalendarEventView,
} from "@avazal/schema/calendar/api";
import type { EventTime } from "@avazal/schema/calendar/calendar";
import type { Meeting } from "@avazal/schema/calendar/invites";
import type { HuddleEntry } from "@avazal/schema/chat/surfaces";
import type { PublicEvent } from "@avazal/schema/public/events";
import { messageId } from "@avazal/schema/public/ids";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";

const bounds = (time: EventTime) =>
  time._tag === "Timed"
    ? { start: time.start.toISOString(), end: time.end.toISOString() }
    : { start: time.startDate, end: time.endDate };

export const eventItem = (
  event: CalendarEventView | CalendarEventDetail
): PublicEvent => {
  const { time, calendarId, kind, availability, status, meetingLink } = event;
  return {
    id: event.id,
    url: objectUrl(event.id as `cevt_${string}`),
    source: "google-calendar",
    title: event.title,
    ...bounds(time),
    allDay: time._tag === "AllDay",
    meetingLink,
    kind,
    availability,
    status,
    calendarId,
  };
};

export const eventDetailItem = (event: CalendarEventDetail): PublicEvent => ({
  ...eventItem(event),
  organizer: event.organizer,
  attendees: event.attendees,
  description: event.description,
  recurring: event.recurring,
  thread: event.thread,
});

export const meetingItem = (
  draft: string,
  meeting: Meeting | null
): PublicEvent => ({
  id: draft,
  url: null,
  source: "google-calendar",
  title: "Meeting",
  start: meeting?.start.toISOString() ?? null,
  end: meeting?.end.toISOString() ?? null,
  allDay: false,
  meetingLink: null,
});

export const huddleItem = (
  huddle: HuddleEntry,
  live: boolean
): PublicEvent => ({
  id: messageId(huddle.conversationId, huddle.messageId),
  url: objectUrl(huddle.conversationId, huddle.messageId),
  source: "slack",
  title: "Huddle",
  start: huddle.startedAt.toISOString(),
  end: huddle.endedAt?.toISOString() ?? null,
  allDay: false,
  meetingLink: huddle.join?.webUrl ?? null,
  conversation: huddle.conversationId,
  live,
  memberIds: huddle.memberIds,
  notesFileId:
    huddle.notesFileId === null
      ? null
      : `${huddle.conversationId}/${huddle.notesFileId}`,
});

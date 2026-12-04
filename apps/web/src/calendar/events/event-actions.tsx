import type { CalendarEventDetail } from "@avazal/schema/calendar/api";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { VideoCameraIcon } from "@phosphor-icons/react";
import { meetingLinkOf, selfInvitee } from "@/calendar/events/event-details";
import { EventResponse } from "@/calendar/events/event-response";

export function EventActions({
  detail,
}: {
  readonly detail: CalendarEventDetail;
}) {
  const meeting = meetingLinkOf(detail);
  const invitee = selfInvitee(detail.attendees);
  if (meeting === null && invitee === undefined) {
    return null;
  }
  return (
    <div className="flex gap-2">
      {meeting === null ? null : (
        <a
          className={`flex h-7 flex-1 items-center justify-center gap-2 rounded-control bg-brand px-3 font-medium text-label text-primary-foreground outline-none hover:bg-brand/90 ${FOCUS_RING}`}
          href={meeting}
          rel="noopener noreferrer"
          target="_blank"
        >
          <VideoCameraIcon className="size-3.5" />
          Join meeting
        </a>
      )}
      {invitee === undefined ? null : (
        <EventResponse eventId={detail.id} me={invitee} />
      )}
    </div>
  );
}

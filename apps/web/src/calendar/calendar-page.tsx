import { useQuery } from "@tanstack/react-query";
import type { CalendarPlace } from "@/calendar/calendar-range";
import { CalendarScreen } from "@/calendar/calendar-screen";
import { useSessionUser } from "@/lib/auth-session-actions";
import { inboxQuery } from "@/mail/mail-queries";
import { useMailEvents } from "@/mail/use-mail-events";

const INBOX_VIEW = { tab: "needs_reply" } as const;

export function CalendarPage({
  date,
  eventId,
  onPlace,
  onSelectEvent,
  view,
}: CalendarPlace & {
  readonly eventId: string | null;
  readonly onPlace: (place: CalendarPlace) => void;
  readonly onSelectEvent: (eventId: string | null) => void;
}) {
  const now = useMailEvents();
  const user = useSessionUser();
  const { data: page } = useQuery(inboxQuery(INBOX_VIEW));
  return (
    <CalendarScreen
      date={date}
      eventId={eventId}
      now={now}
      onPlace={onPlace}
      onSelectEvent={onSelectEvent}
      page={page ?? null}
      user={user}
      view={view}
    />
  );
}

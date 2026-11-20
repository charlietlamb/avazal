import { useQuery } from "@tanstack/react-query";
import type { CalendarPlace } from "@/calendar/calendar-range";
import { CalendarScreen } from "@/calendar/layout/calendar-screen";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { inboxQuery } from "@/mail/data/mail-queries";
import { useMailEvents } from "@/mail/data/use-mail-events";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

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
  const { gmail } = useWorkspaceFeatures();
  const { data: page } = useQuery({
    ...inboxQuery(INBOX_VIEW),
    enabled: gmail,
  });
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

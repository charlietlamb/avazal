import type {
  CalendarEventDetail,
  EventResponse,
} from "@avazal/schema/calendar/api";
import type { QueryClient } from "@tanstack/react-query";
import { respondToEvent } from "@/calendar/calendar-api";
import { eventDetailQuery } from "@/calendar/calendar-queries";
import { optimisticMutation } from "@/data/mutate";

const withResponse = (
  detail: CalendarEventDetail,
  response: EventResponse
): CalendarEventDetail => ({
  ...detail,
  attendees: detail.attendees.map((attendee) =>
    attendee.self ? { ...attendee, responseStatus: response } : attendee
  ),
});

const KEEP_CACHE = () => Promise.resolve();

export const respondMutation = (
  queryClient: QueryClient,
  eventId: string,
  run: (response: EventResponse) => Promise<void> = (response) =>
    respondToEvent(eventId, response)
) => {
  const { queryKey } = eventDetailQuery(eventId);
  return optimisticMutation<EventResponse>(queryClient, {
    patch: (response) =>
      queryClient.setQueryData(
        queryKey,
        (current) => current && withResponse(current, response)
      ),
    run,
    scope: () => [queryKey],
    settle: KEEP_CACHE,
  });
};

import type { CalendarView } from "@avazal/schema/calendar-api";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { selectCalendars } from "@/calendar/calendar-api";
import {
  calendarsQuery,
  refreshCalendarEvents,
} from "@/calendar/calendar-queries";

const SELECTION = ["calendar-selection"] as const;

export const toggleCalendar = (queryClient: QueryClient, id: string) => {
  const { queryKey } = calendarsQuery();
  queryClient.cancelQueries({ queryKey }).catch(() => undefined);
  const next = (queryClient.getQueryData(queryKey) ?? []).map((calendar) =>
    calendar.id === id
      ? { ...calendar, selected: !calendar.selected }
      : calendar
  );
  queryClient.setQueryData(queryKey, next);
  return next.filter(({ selected }) => selected).map((calendar) => calendar.id);
};

export interface CalendarSelection {
  readonly calendars: readonly CalendarView[] | undefined;
  readonly toggle: (id: string) => void;
}

export const useCalendarSelection = (): CalendarSelection => {
  const queryClient = useQueryClient();
  const calendars = useQuery(calendarsQuery());
  const { queryKey } = calendarsQuery();
  const select = useMutation({
    mutationKey: SELECTION,
    mutationFn: selectCalendars,
    scope: { id: "calendar-selection" },
    onSuccess: (next) => {
      if (queryClient.isMutating({ mutationKey: SELECTION }) === 1) {
        queryClient.setQueryData(queryKey, next);
      }
      refreshCalendarEvents(queryClient);
    },
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });
  const toggle = (id: string) => select.mutate(toggleCalendar(queryClient, id));
  return { calendars: calendars.data, toggle };
};

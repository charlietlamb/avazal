import type { CalendarView } from "@avazal/schema/calendar-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { selectCalendars } from "@/calendar/calendar-api";
import {
  calendarsQuery,
  refreshCalendarEvents,
} from "@/calendar/calendar-queries";

const SELECTION = ["calendar-selection"] as const;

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
  const toggle = (id: string) => {
    const next = (queryClient.getQueryData(queryKey) ?? []).map((calendar) =>
      calendar.id === id
        ? { ...calendar, selected: !calendar.selected }
        : calendar
    );
    queryClient.setQueryData(queryKey, next);
    select.mutate(
      next.filter(({ selected }) => selected).map((calendar) => calendar.id)
    );
  };
  return { calendars: calendars.data, toggle };
};

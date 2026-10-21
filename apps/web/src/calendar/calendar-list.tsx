import { cn } from "@avazal/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { selectCalendars } from "@/calendar/calendar-api";
import {
  calendarsQuery,
  refreshCalendarEvents,
} from "@/calendar/calendar-queries";

const SELECTION = ["calendar-selection"] as const;

export function CalendarList() {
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
  const list = calendars.data ?? [];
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
  return (
    <ul aria-label="Calendars" className="flex flex-wrap gap-1.5">
      {list.map((calendar) => (
        <li key={calendar.id}>
          <button
            aria-pressed={calendar.selected}
            className={cn(
              "flex h-6 items-center gap-1.5 rounded-sm border border-border px-2 text-[12px] leading-4",
              calendar.selected
                ? "bg-selected text-ink"
                : "text-ink-faint line-through"
            )}
            onClick={() => toggle(calendar.id)}
            type="button"
          >
            <span
              className="size-1.5 rounded-full bg-ink-faint"
              style={
                calendar.color === null
                  ? undefined
                  : { backgroundColor: calendar.color }
              }
            />
            {calendar.summary}
          </button>
        </li>
      ))}
    </ul>
  );
}

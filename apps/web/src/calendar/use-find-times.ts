import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { suggestTimes } from "@/calendar/calendar-api";
import type { CalendarWindow } from "@/calendar/calendar-layout";
import {
  type FindTimesValues,
  MEETING_DURATIONS,
  searchWindow,
  slotRequest,
} from "@/calendar/find-times";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";

const FALLBACK_MINUTES = 30;

const durationOptions = (preferred: number) =>
  [...new Set([...MEETING_DURATIONS, preferred])]
    .toSorted((left, right) => left - right)
    .map((minutes) => ({ label: `${minutes} min`, value: String(minutes) }));

export function useFindTimes(window: CalendarWindow) {
  const preferences = useQuery(schedulingPreferencesQuery);
  const preferred = preferences.data?.meetingMinutes ?? FALLBACK_MINUTES;
  const suggestion = useMutation({ mutationFn: suggestTimes });
  const range = searchWindow(window, new Date());
  const defaultValues: FindTimesValues = {
    attendees: "",
    durationMinutes: String(preferred),
  };
  const form = useAppForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      if (range !== null) {
        await suggestion.mutateAsync(slotRequest(value, range));
      }
    },
  });
  return {
    form,
    isPast: range === null,
    options: durationOptions(preferred),
    suggestion,
  };
}

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { refreshCalendar } from "@/calendar/calendar-queries";
import { CONTACTS_KEY } from "@/contacts/contacts-api";
import { connectMailEvents } from "@/mail/mail-event-source";
import { mailHint } from "@/mail/mail-feed";
import { refreshMail, THREAD_ACTION_KEY } from "@/mail/mail-queries";

const CLOCK_TICK_MS = 60_000;

export function useMailEvents() {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    const refresh = () => {
      setNow(new Date());
      refreshCalendar(queryClient);
      if (queryClient.isMutating({ mutationKey: THREAD_ACTION_KEY }) === 0) {
        refreshMail(queryClient);
      }
    };
    const close = connectMailEvents({
      create: () => new EventSource("/v1/mail/events"),
      onCalendarChanged: () => refreshCalendar(queryClient),
      onContactsChanged: () =>
        queryClient.invalidateQueries({ queryKey: CONTACTS_KEY }),
      onOpen: refresh,
      onMessage: (data) => {
        refresh();
        mailHint(data).catch(() => undefined);
      },
      random: Math.random,
      setTimer: (run, delay) => setTimeout(run, delay),
      clearTimer: clearTimeout,
    });
    return () => {
      clearInterval(tick);
      close();
    };
  }, [queryClient]);

  return now;
}

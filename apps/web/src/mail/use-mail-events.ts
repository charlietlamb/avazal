import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { connectMailEvents } from "@/mail/mail-event-source";
import { refreshMail, THREAD_ACTION_KEY } from "@/mail/mail-queries";
import { outboxHint } from "@/mail/outbox-feed";

const CLOCK_TICK_MS = 60_000;

export function useMailEvents() {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    const refresh = () => {
      setNow(new Date());
      if (queryClient.isMutating({ mutationKey: THREAD_ACTION_KEY }) === 0) {
        refreshMail(queryClient);
      }
    };
    const close = connectMailEvents({
      create: () => new EventSource("/v1/mail/events"),
      onOpen: refresh,
      onMessage: (data) => {
        refresh();
        outboxHint(data).catch(() => undefined);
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

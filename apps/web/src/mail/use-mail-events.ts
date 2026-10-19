import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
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
    const events = new EventSource("/v1/mail/events");
    events.onmessage = (message) => {
      refresh();
      outboxHint(message.data).catch(() => undefined);
    };
    events.onopen = refresh;
    return () => {
      clearInterval(tick);
      events.close();
    };
  }, [queryClient]);

  return now;
}

import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { refreshCalendar } from "@/calendar/calendar-queries";
import { CONTACTS_KEY } from "@/contacts/contacts-queries";
import { userPresence } from "@/lib/desktop/user-presence";
import { connectEventStream, reconnectDelay } from "@/lib/network/event-stream";
import { shareConnection } from "@/lib/network/shared-connection";
import { mailFeed } from "@/mail/data/mail-feed";
import { mailRefresher } from "@/mail/threads/refresh-after-actions";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

const CLOCK_TICK_MS = 60_000;

/* Every surface showing mail resets its clock when an event lands. */
const clocks = new Set<() => void>();

const connectMailEvents = (queryClient: QueryClient) => {
  const mail = mailRefresher(queryClient);
  let connectedAt = 0;
  const refresh = (olderThan?: number) => {
    for (const tick of clocks) {
      tick();
    }
    refreshCalendar(queryClient);
    mail.refresh(olderThan);
  };
  let retries = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const resume = () => {
    retry = undefined;
    mailFeed.resume().then(() => {
      retries = 0;
    }, retryLater);
  };
  const retryLater = (error: unknown) => {
    console.error("Mail event catch-up failed", error);
    if (retry === undefined) {
      retry = setTimeout(resume, reconnectDelay(retries, Math.random()));
      retries += 1;
    }
  };
  const close = connectEventStream({
    create: () => {
      connectedAt = Date.now();
      return new EventSource("/v1/mail/events");
    },
    listeners: {
      "calendar.changed": () => refreshCalendar(queryClient),
      "contacts.changed": () =>
        queryClient.invalidateQueries({ queryKey: CONTACTS_KEY }),
    },
    onOpen: () => {
      refresh(connectedAt);
      resume();
    },
    onMessage: (data) => {
      refresh(Date.now());
      mailFeed.hint(data).catch(retryLater);
    },
    presence: userPresence,
    random: Math.random,
    setTimer: (run, delay) => setTimeout(run, delay),
    clearTimer: clearTimeout,
  });
  return () => {
    mail.close();
    clearTimeout(retry);
    close();
  };
};

export function useMailEvents() {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => new Date());
  const { google } = useWorkspaceFeatures();

  useEffect(() => {
    const tick = () => setNow(new Date());
    const clock = setInterval(tick, CLOCK_TICK_MS);
    clocks.add(tick);
    const close = google
      ? shareConnection("mail", () => connectMailEvents(queryClient))
      : undefined;
    return () => {
      clearInterval(clock);
      clocks.delete(tick);
      close?.();
    };
  }, [queryClient, google]);

  return now;
}

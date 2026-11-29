import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { refreshSharedGrants } from "@/access/share-queries";
import { refreshCalendar } from "@/calendar/calendar-queries";
import { CONTACTS_KEY } from "@/contacts/contacts-queries";
import { CHANGE_REJECTED_TOAST } from "@/errors/error-copy";
import { presentToast } from "@/errors/show-error-toast";
import { userPresence } from "@/lib/desktop/user-presence";
import { connectEventStream, reconnectDelay } from "@/lib/network/event-stream";
import {
  shareConnection,
  VIEW_SWITCH_LINGER_MS,
} from "@/lib/network/shared-connection";
import { connectMailFeed, type FeedListener } from "@/mail/data/mail-feed";
import { sendTracker } from "@/mail/sending/send-tracker";
import { mailRefresher } from "@/mail/threads/refresh-after-actions";
import { threadActionWatch } from "@/mail/threads/thread-action-watch";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

const CLOCK_TICK_MS = 60_000;

/* Every surface showing mail resets its clock when an event lands. */
const clocks = new Set<() => void>();

const feedListener: FeedListener = {
  failed: ({ threadId }) => {
    if (threadActionWatch.watches(threadId)) {
      presentToast(CHANGE_REJECTED_TOAST);
    }
  },
  updated: sendTracker.updated,
};

const connectMailEvents = (queryClient: QueryClient) => {
  const mail = mailRefresher(queryClient);
  const feed = connectMailFeed(feedListener, mail.refresh);
  const refresh = () => {
    for (const tick of clocks) {
      tick();
    }
    refreshCalendar(queryClient);
  };
  let retries = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const resume = () => {
    retry = undefined;
    feed.open().then(
      () => {
        retries = 0;
      },
      (error: unknown) => {
        mail.refresh();
        retryLater(error);
      }
    );
  };
  const retryLater = (error: unknown) => {
    console.error("Mail event catch-up failed", error);
    if (retry === undefined) {
      retry = setTimeout(resume, reconnectDelay(retries, Math.random()));
      retries += 1;
    }
  };
  const close = connectEventStream({
    create: () => new EventSource("/v1/mail/events"),
    listeners: {
      "calendar.changed": () => refreshCalendar(queryClient),
      "contacts.changed": () =>
        queryClient.invalidateQueries({ queryKey: CONTACTS_KEY }),
      "shared.changed": (data) => refreshSharedGrants(queryClient, data),
    },
    onOpen: () => {
      refresh();
      resume();
    },
    onMessage: (data) => {
      refresh();
      feed.hint(data).catch(retryLater);
    },
    presence: userPresence,
    random: Math.random,
    setTimer: (run, delay) => setTimeout(run, delay),
    clearTimer: clearTimeout,
  });
  return () => {
    feed.close();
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
      ? shareConnection(
          "mail",
          () => connectMailEvents(queryClient),
          VIEW_SWITCH_LINGER_MS
        )
      : undefined;
    return () => {
      clearInterval(clock);
      clocks.delete(tick);
      close?.();
    };
  }, [queryClient, google]);

  return now;
}

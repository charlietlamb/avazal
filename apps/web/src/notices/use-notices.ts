import { noticeFeed } from "@avazal/schema/chat/notices/feed";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { Effect, Fiber, Stream } from "effect";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { deliverNotice, showInApp } from "@/notices/deliver-notice";

const NOTICES_URL = "/v1/notices/events";
const WAKE_EVENTS = ["online", "focus", "pageshow"] as const;

const browserWake = Stream.async<Event>((emit) => {
  const wake = (event: Event) => emit.single(event);
  for (const type of WAKE_EVENTS) {
    window.addEventListener(type, wake);
  }
  return Effect.sync(() => {
    for (const type of WAKE_EVENTS) {
      window.removeEventListener(type, wake);
    }
  });
});

const connect = (lastEventId: string | null, signal: AbortSignal) =>
  fetch(NOTICES_URL, {
    credentials: "include",
    headers:
      lastEventId === null
        ? { accept: "text/event-stream" }
        : { accept: "text/event-stream", "last-event-id": lastEventId },
    signal,
  });

export const opener = (router: AnyRouter, notice: Notice) => () => {
  router.navigate({ href: notice.path }).catch(() => undefined);
};

export function useNotices(userId: string | null) {
  const router = useRouter();

  useEffect(() => {
    if (userId === null) {
      return;
    }
    if (desktop !== null) {
      return desktop.on("notice", (notice) =>
        showInApp(notice, opener(router, notice))
      );
    }
    const fiber = Effect.runFork(
      noticeFeed({ connect, wake: browserWake }).pipe(
        Stream.runForEach((notice) =>
          Effect.sync(() => deliverNotice(notice, opener(router, notice)))
        )
      )
    );
    return () => {
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, [router, userId]);
}

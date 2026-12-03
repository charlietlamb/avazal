import { NOTICE_OFFERS_PATH } from "@avazal/schema/api/chat/notices";
import { noticeFeed } from "@avazal/schema/chat/notices/feed";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { Effect, Fiber, Stream } from "effect";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { browserNoticeDelivery } from "@/notices/browser-notice-delivery";
import { retractNotice, showInApp } from "@/notices/deliver-notice";
import { asLeader } from "@/notices/notice-leader";
import { useNoticePermissionPrompt } from "@/notices/use-notice-permission-prompt";

const NOTICE_TABS = "avazal:notices";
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
  fetch(NOTICE_OFFERS_PATH, {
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
  useNoticePermissionPrompt(userId !== null);

  useEffect(() => {
    if (userId === null) {
      return;
    }
    if (desktop !== null) {
      const unsubscribe = desktop.on("notice", (notice) =>
        showInApp(notice, opener(router, notice))
      );
      const unsubscribeRetraction = desktop.on(
        "noticeRetracted",
        retractNotice
      );
      return () => {
        unsubscribe();
        unsubscribeRetraction();
      };
    }
    const channel = `${NOTICE_TABS}:${userId}`;
    const delivery = browserNoticeDelivery(
      new BroadcastChannel(channel),
      (notice) => opener(router, notice)
    );
    const fiber = Effect.runFork(
      asLeader(
        navigator.locks,
        NOTICE_TABS,
        noticeFeed({ connect, wake: browserWake }).pipe(
          Stream.runForEach((frame) =>
            Effect.sync(() => delivery.deliver(frame))
          )
        )
      )
    );
    return () => {
      delivery.close();
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, [router, userId]);
}

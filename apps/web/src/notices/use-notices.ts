import { noticeFeed } from "@avazal/schema/chat/notices/feed";
import {
  decodeNoticeFrame,
  encodeNoticeFrame,
  type Notice,
} from "@avazal/schema/chat/notices/notice";
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { Effect, Fiber, Option, Stream } from "effect";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import {
  deliverFrame,
  type NoticeOpener,
  receiveFrame,
  showInApp,
} from "@/notices/deliver-notice";
import { asLeader } from "@/notices/notice-leader";
import { useNoticePermissionPrompt } from "@/notices/use-notice-permission-prompt";

const NOTICES_URL = "/v1/notices/events";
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
  useNoticePermissionPrompt(userId !== null);

  useEffect(() => {
    if (userId === null) {
      return;
    }
    if (desktop !== null) {
      const unsubscribe = desktop.on("notice", (notice) =>
        showInApp(notice, opener(router, notice))
      );
      return () => unsubscribe();
    }
    const tabs = new BroadcastChannel(NOTICE_TABS);
    const share = (frame: Parameters<typeof encodeNoticeFrame>[0]) =>
      tabs.postMessage(encodeNoticeFrame(frame));
    const open: NoticeOpener = (notice) => () => {
      share({ _tag: "NoticeRetracted", id: notice.id });
      opener(router, notice)();
    };
    tabs.onmessage = (event: MessageEvent<unknown>) =>
      Option.map(decodeNoticeFrame(event.data), (frame) =>
        receiveFrame(frame, open)
      );
    const fiber = Effect.runFork(
      asLeader(
        navigator.locks,
        NOTICE_TABS,
        noticeFeed({ connect, wake: browserWake }).pipe(
          Stream.runForEach((frame) =>
            Effect.sync(() => deliverFrame(frame, open, share))
          )
        )
      )
    );
    return () => {
      tabs.close();
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, [router, userId]);
}

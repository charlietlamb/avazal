import { noticeFeed } from "@avazal/schema/chat/notices/feed";
import {
  type Notice,
  noticeAction,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { useRouter } from "@tanstack/react-router";
import { Effect, Fiber, Schema, Stream } from "effect";
import { useEffect, useEffectEvent } from "react";
import { chatNotifier, showBrowserNotice } from "@/chat/notify";
import { showChatReminder } from "@/components/chat/feedback/chat-toasts";
import { desktop } from "@/lib/desktop/desktop";
import { windowAttended } from "@/lib/desktop/window-attention";
import { storedSchema } from "@/lib/storage/stored-schema";

const NOTICES_URL = "/v1/notices/events";
const WAKE_EVENTS = ["online", "focus", "pageshow"] as const;

const shownStore = storedSchema(
  "avazal:chat-reminders-fired",
  Schema.Array(Schema.String),
  []
);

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

export function useNotices(userId: string | null) {
  const router = useRouter();

  const deliver = useEffectEvent((notice: Notice) => {
    const shown = shownStore.read();
    const action = noticeAction(notice, {
      attended: windowAttended(),
      href: window.location.href,
      nativeAllowed: chatNotifier().permission() === "granted",
      shown: (id) => shown.includes(id),
    });
    if (action === "skip") {
      return;
    }
    shownStore.write(rememberShown(shown, notice.id));
    const open = () => {
      router.navigate({ href: notice.path }).catch(() => undefined);
    };
    if (action === "native") {
      showBrowserNotice(notice, open);
    } else {
      showChatReminder(notice.id, notice.title, notice.body, open);
    }
  });

  useEffect(() => {
    if (userId === null) {
      return;
    }
    if (desktop !== null) {
      return desktop.on("notice", (notice) =>
        showChatReminder(notice.id, notice.title, notice.body, () => {
          router.navigate({ href: notice.path }).catch(() => undefined);
        })
      );
    }
    const fiber = Effect.runFork(
      noticeFeed({ connect, wake: browserWake }).pipe(
        Stream.runForEach((notice) => Effect.sync(() => deliver(notice)))
      )
    );
    return () => {
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, [router, userId]);
}

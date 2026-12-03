import { readFileSync, writeFileSync } from "node:fs";
import { NOTICE_OFFERS_PATH } from "@avazal/schema/api/chat/notices";
import { makeNoticeClaim, noticeFeed } from "@avazal/schema/chat/notices/feed";
import {
  isRetraction,
  type Notice,
  type NoticeAction,
  type NoticeFrame,
  noticeAction,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { Effect, Fiber, Option, PubSub, Queue, Schema, Stream } from "effect";
import type { BrowserWindow } from "electron";
import { absorbCookies, apiHeaders } from "./auth/api-session";
import type { CookieJar } from "./auth/cookie-jar";
import {
  dispatchNativeNotice,
  type NativeNotice,
} from "./native-notice-dispatch";

const NATIVE_LIMIT = 50;
const PENDING_LIMIT = 512;
const decodeShown = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Array(Schema.String))
);

interface NoticeSurface {
  readonly apiUrl: string;
  readonly createNative: (notice: Notice) => NativeNotice;
  readonly deliverInApp: (notice: Notice) => void;
  readonly jar: Promise<CookieJar>;
  readonly native: boolean;
  readonly retractInApp: (id: string) => void;
  readonly shownFile: string;
  readonly window: () => BrowserWindow | null;
}

const readShown = (file: string): readonly string[] => {
  try {
    return Option.getOrElse(decodeShown(readFileSync(file, "utf8")), () => []);
  } catch {
    return [];
  }
};

const attended = (window: BrowserWindow | null) =>
  window?.isVisible() === true && window.isFocused() && !window.isMinimized();

export const startNotices = (surface: NoticeSurface) => {
  let shown = readShown(surface.shownFile);
  const wakes = Effect.runSync(PubSub.unbounded<void>());
  const native = new Map<string, NativeNotice>();
  let abandoned: readonly string[] = [];
  let retracted: readonly string[] = [];
  let stopped = false;
  const pending = new Map<string, "queued" | "retracted">();
  const wasRetracted = (id: string) =>
    pending.get(id) === "retracted" || retracted.includes(id);

  const close = (id: string) => {
    native.get(id)?.close();
    native.delete(id);
  };

  const retract = (id: string) => {
    if (pending.has(id)) {
      pending.set(id, "retracted");
    }
    retracted = rememberShown(retracted, id);
    close(id);
    surface.retractInApp(id);
  };

  const trackNative = (notice: Notice) => {
    close(notice.id);
    const notification = surface.createNative(notice);
    native.set(notice.id, notification);
    const [oldest] = native.keys();
    if (native.size > NATIVE_LIMIT && oldest !== undefined) {
      native.delete(oldest);
    }
    return notification;
  };

  const actionFor = (notice: Notice, nativeAllowed = surface.native) => {
    const window = surface.window();
    return noticeAction(notice, {
      attended: attended(window),
      href: window?.webContents.getURL() ?? "",
      nativeAllowed,
      shown: (id) => shown.includes(id),
    });
  };

  const recordShown = (id: string) => {
    shown = rememberShown(shown, id);
    try {
      writeFileSync(surface.shownFile, JSON.stringify(shown));
    } catch (error) {
      console.error(`shown notices not saved: ${String(error)}`);
    }
  };

  const showInApp = (notice: Notice) => {
    surface.deliverInApp(notice);
    recordShown(notice.id);
  };

  const fallbackInApp = (notice: Notice, error: unknown) => {
    native.delete(notice.id);
    console.error(`native notice not shown: ${String(error)}`);
    if (
      !(stopped || wasRetracted(notice.id)) &&
      surface.window() !== null &&
      actionFor(notice, false) === "inApp"
    ) {
      showInApp(notice);
    }
  };

  const showLegacy = (notice: Notice, action: NoticeAction) => {
    if (action === "inApp") {
      showInApp(notice);
    } else if (action === "native") {
      try {
        trackNative(notice).show();
        recordShown(notice.id);
      } catch (error) {
        fallbackInApp(notice, error);
      }
    }
  };

  const showOfferedNative = async (notice: Notice) => {
    try {
      const result = await dispatchNativeNotice(trackNative(notice));
      if (result === "shown" && !wasRetracted(notice.id)) {
        recordShown(notice.id);
      }
      return result;
    } catch (error) {
      fallbackInApp(notice, error);
      if (!shown.includes(notice.id)) {
        abandoned = rememberShown(abandoned, notice.id);
      }
      return "failed";
    }
  };

  const deliver = (frame: NoticeFrame) => {
    if (isRetraction(frame)) {
      retract(frame.id);
      return;
    }
    if (
      !(
        native.has(frame.id) ||
        wasRetracted(frame.id) ||
        abandoned.includes(frame.id)
      )
    ) {
      showLegacy(frame, actionFor(frame));
    }
  };

  const request = async (path: string, init: RequestInit) => {
    const jar = await surface.jar;
    const response = await fetch(new URL(path, surface.apiUrl), {
      ...init,
      headers: {
        ...apiHeaders(jar),
        ...init.headers,
      },
      cache: "no-store",
    });
    absorbCookies(jar, response);
    return response;
  };
  const connect = (lastEventId: string | null, signal: AbortSignal) =>
    request(NOTICE_OFFERS_PATH, {
      headers: {
        accept: "text/event-stream",
        ...(lastEventId === null ? {} : { "last-event-id": lastEventId }),
      },
      signal,
    });
  const { acknowledge, claim, release } = makeNoticeClaim(request);
  const eligibleAction = (notice: Notice) => {
    if (stopped || wasRetracted(notice.id)) {
      return "skip";
    }
    const action = actionFor(notice);
    return action === "inApp" && surface.window() === null ? "skip" : action;
  };
  const acceptOffer = (notice: Notice) =>
    Effect.gen(function* () {
      if (
        abandoned.includes(notice.id) ||
        wasRetracted(notice.id) ||
        stopped ||
        (eligibleAction(notice) === "skip" && !shown.includes(notice.id)) ||
        !(yield* claim(notice.id))
      ) {
        return;
      }
      const action = eligibleAction(notice);
      if (action === "inApp") {
        showInApp(notice);
      } else if (action === "native") {
        const result = yield* Effect.promise(() => showOfferedNative(notice));
        if (result === "uncertain") {
          console.error(
            "native notice dispatch unconfirmed; leaving lease to expire"
          );
          abandoned = rememberShown(abandoned, notice.id);
          return;
        }
      }
      if (shown.includes(notice.id) && !wasRetracted(notice.id)) {
        yield* acknowledge(notice.id);
      } else {
        yield* release(notice.id);
      }
    }).pipe(Effect.uninterruptible);

  const acceptLegacy = (notice: Notice) => {
    if (!abandoned.includes(notice.id)) {
      showLegacy(notice, eligibleAction(notice));
    }
  };

  const processNoticeFeed = Effect.scoped(
    Effect.gen(function* () {
      const queue = yield* Queue.dropping<Notice>(PENDING_LIMIT);
      yield* Effect.forkScoped(
        Stream.fromQueue(queue, { maxChunkSize: 1, shutdown: true }).pipe(
          Stream.runForEach((notice) =>
            (notice.offered
              ? acceptOffer(notice)
              : Effect.sync(() => acceptLegacy(notice))
            ).pipe(
              Effect.ensuring(Effect.sync(() => pending.delete(notice.id)))
            )
          )
        )
      );
      yield* noticeFeed({ connect, wake: Stream.fromPubSub(wakes) }).pipe(
        Stream.runForEach((frame) =>
          Effect.gen(function* () {
            if (isRetraction(frame)) {
              retract(frame.id);
              return;
            }
            if (pending.has(frame.id) || wasRetracted(frame.id)) {
              return;
            }
            pending.set(frame.id, "queued");
            if (!(yield* Queue.offer(queue, frame))) {
              pending.delete(frame.id);
              if (!frame.offered) {
                acceptLegacy(frame);
              }
            }
          })
        )
      );
    })
  );
  const fiber = Effect.runFork(processNoticeFeed);

  return {
    deliver,
    wake: () => Effect.runSync(PubSub.publish(wakes, undefined)),
    stop: () => {
      stopped = true;
      return Effect.runFork(Fiber.interrupt(fiber));
    },
  };
};

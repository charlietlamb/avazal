import { readFileSync, writeFileSync } from "node:fs";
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
import type { CookieJar } from "./auth/cookie-jar";
import {
  dispatchNativeNotice,
  type NativeNotice,
} from "./native-notice-dispatch";
import { type NoticeSession, noticeSessionFeed } from "./notices-session";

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

  const rendererReady = () => {
    const window = surface.window();
    return window !== null && !window.webContents.isLoadingMainFrame();
  };

  const showInApp = (notice: Notice) => {
    if (rendererReady()) {
      surface.deliverInApp(notice);
      recordShown(notice.id);
    }
  };

  const fallbackInApp = (notice: Notice, error: unknown) => {
    native.delete(notice.id);
    console.error(`native notice not shown: ${String(error)}`);
    if (
      !(stopped || wasRetracted(notice.id)) &&
      actionFor(notice, false) === "inApp"
    ) {
      showInApp(notice);
    }
  };

  const showNative = async (notice: Notice, session?: NoticeSession) => {
    try {
      const result = await dispatchNativeNotice(trackNative(notice));
      if (session?.current() === false) {
        close(notice.id);
        return result;
      }
      if (result === "shown" && !(stopped || wasRetracted(notice.id))) {
        recordShown(notice.id);
      }
      if (result === "uncertain") {
        abandoned = rememberShown(abandoned, notice.id);
      }
      return result;
    } catch (error) {
      if (session?.current() === false) {
        close(notice.id);
        return "failed";
      }
      fallbackInApp(notice, error);
      if (!shown.includes(notice.id)) {
        abandoned = rememberShown(abandoned, notice.id);
      }
      return "failed";
    }
  };

  const showLegacy = (
    notice: Notice,
    action: NoticeAction,
    session?: NoticeSession
  ) => {
    if (action === "inApp") {
      showInApp(notice);
    } else if (action === "native" && !native.has(notice.id)) {
      showNative(notice, session);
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

  const eligibleAction = (notice: Notice) => {
    if (stopped || wasRetracted(notice.id)) {
      return "skip";
    }
    const action = actionFor(notice);
    return action === "inApp" && !rendererReady() ? "skip" : action;
  };
  const acceptOffer = (notice: Notice, session: NoticeSession) =>
    Effect.gen(function* () {
      if (
        abandoned.includes(notice.id) ||
        wasRetracted(notice.id) ||
        stopped ||
        (eligibleAction(notice) === "skip" && !shown.includes(notice.id)) ||
        !(yield* session.claim(notice.id)) ||
        !session.current()
      ) {
        return;
      }
      const action = eligibleAction(notice);
      if (action === "inApp") {
        showInApp(notice);
      } else if (action === "native") {
        const result = yield* Effect.promise(() => showNative(notice, session));
        if (result === "uncertain") {
          console.error(
            "native notice dispatch unconfirmed; leaving lease to expire"
          );
          return;
        }
      }
      if (shown.includes(notice.id) && !wasRetracted(notice.id)) {
        yield* session.acknowledge(notice.id);
      } else {
        yield* session.release(notice.id);
      }
    }).pipe(Effect.uninterruptible);

  const acceptLegacy = (notice: Notice, session: NoticeSession) => {
    if (session.current() && !abandoned.includes(notice.id)) {
      showLegacy(notice, eligibleAction(notice), session);
    }
  };

  const processNoticeFeed = Effect.scoped(
    Effect.gen(function* () {
      const queue = yield* Queue.dropping<{
        readonly notice: Notice;
        readonly session: NoticeSession;
      }>(PENDING_LIMIT);
      yield* Effect.forkScoped(
        Stream.fromQueue(queue, { maxChunkSize: 1, shutdown: true }).pipe(
          Stream.runForEach(({ notice, session }) =>
            (notice.offered
              ? acceptOffer(notice, session)
              : Effect.sync(() => acceptLegacy(notice, session))
            ).pipe(
              Effect.ensuring(Effect.sync(() => pending.delete(notice.id)))
            )
          )
        )
      );
      yield* noticeSessionFeed(
        surface.apiUrl,
        surface.jar,
        Stream.fromPubSub(wakes)
      ).pipe(
        Stream.filter(({ session }) => session.current()),
        Stream.runForEach(({ frame, session }) =>
          Effect.gen(function* () {
            if (isRetraction(frame)) {
              retract(frame.id);
              return;
            }
            if (pending.has(frame.id) || wasRetracted(frame.id)) {
              return;
            }
            pending.set(frame.id, "queued");
            if (!(yield* Queue.offer(queue, { notice: frame, session }))) {
              pending.delete(frame.id);
              if (!frame.offered) {
                acceptLegacy(frame, session);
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

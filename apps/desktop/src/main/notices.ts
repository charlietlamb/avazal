import { readFileSync, writeFileSync } from "node:fs";
import { noticeFeed } from "@avazal/schema/chat/notices/feed";
import {
  isRetraction,
  type Notice,
  type NoticeFrame,
  noticeAction,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { Effect, Fiber, Option, PubSub, Schema, Stream } from "effect";
import type { BrowserWindow } from "electron";
import { absorbCookies, apiHeaders } from "./auth/api-session";
import type { CookieJar } from "./auth/cookie-jar";

const NOTICES_PATH = "/v1/notices/events";
const NATIVE_LIMIT = 50;
const decodeShown = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Array(Schema.String))
);

interface NoticeSurface {
  readonly apiUrl: string;
  readonly deliverInApp: (notice: Notice) => void;
  readonly jar: Promise<CookieJar>;
  readonly native: boolean;
  readonly showNative: (notice: Notice) => { readonly close: () => void };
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
  const native = new Map<string, { readonly close: () => void }>();

  const close = (id: string) => {
    native.get(id)?.close();
    native.delete(id);
  };

  const showNative = (notice: Notice) => {
    close(notice.id);
    native.set(notice.id, surface.showNative(notice));
    const [oldest] = native.keys();
    if (native.size > NATIVE_LIMIT && oldest !== undefined) {
      native.delete(oldest);
    }
  };

  const show = (notice: Notice) => {
    const window = surface.window();
    const action = noticeAction(notice, {
      attended: attended(window),
      href: window?.webContents.getURL() ?? "",
      nativeAllowed: surface.native,
      shown: (id) => shown.includes(id),
    });
    if (action === "skip") {
      return;
    }
    shown = rememberShown(shown, notice.id);
    try {
      writeFileSync(surface.shownFile, JSON.stringify(shown));
    } catch (error) {
      console.error(`shown notices not saved: ${String(error)}`);
    }
    if (action === "native") {
      showNative(notice);
    } else {
      surface.deliverInApp(notice);
    }
  };

  const deliver = (frame: NoticeFrame) =>
    isRetraction(frame) ? close(frame.id) : show(frame);

  const connect = async (lastEventId: string | null, signal: AbortSignal) => {
    const jar = await surface.jar;
    const response = await fetch(new URL(NOTICES_PATH, surface.apiUrl), {
      headers: {
        ...apiHeaders(jar),
        accept: "text/event-stream",
        ...(lastEventId === null ? {} : { "last-event-id": lastEventId }),
      },
      cache: "no-store",
      signal,
    });
    absorbCookies(jar, response);
    return response;
  };

  const fiber = Effect.runFork(
    noticeFeed({ connect, wake: Stream.fromPubSub(wakes) }).pipe(
      Stream.runForEach((notice) => Effect.sync(() => deliver(notice)))
    )
  );

  return {
    deliver,
    wake: () => Effect.runSync(PubSub.publish(wakes, undefined)),
    stop: () => Effect.runFork(Fiber.interrupt(fiber)),
  };
};

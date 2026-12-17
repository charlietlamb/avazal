import { describe, expect, spyOn, test } from "bun:test";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  NOTICE_ACK_PATH,
  NOTICE_CLAIM_PATH,
  NOTICE_RELEASE_PATH,
} from "@avazal/schema/api/chat/notices";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  encodeNoticeFrame,
  type Notice,
  type NoticeFrame,
} from "@avazal/schema/chat/notices/notice";
import type { BrowserWindow } from "electron";
import type { CookieJar } from "./auth/cookie-jar";
import { startNotices } from "./notices";

const notice = (id: string): Notice => ({
  id,
  reason: "mention",
  title: "Maya in #design",
  body: "look",
  path: "/chat",
  place: {
    conversationId: ConversationId.make("chcv_design"),
    threadRootId: null,
  },
  delivery: "native",
  inApp: false,
  at: new Date(0),
});

type Surface = Parameters<typeof startNotices>[0];

const nativeNotice = (show: () => void, close: () => void = () => undefined) =>
  Object.assign(new EventEmitter(), { show, close });

const surface = (overrides: Partial<Surface> = {}) => {
  const closed: string[] = [];
  const notices = startNotices({
    apiUrl: "http://127.0.0.1:9",
    jar: new Promise<CookieJar>(() => undefined),
    native: true,
    shownFile: join(mkdtempSync(join(tmpdir(), "notices-")), "shown.json"),
    window: () => null,
    deliverInApp: () => undefined,
    retractInApp: () => undefined,
    createNative: ({ id }) =>
      nativeNotice(
        () => undefined,
        () => closed.push(id)
      ),
    ...overrides,
  });
  return { closed, notices };
};

describe("startNotices", () => {
  test("a retraction closes the native notification it names, once", () => {
    const { closed, notices } = surface();
    notices.deliver(notice("a"));
    notices.deliver(notice("b"));
    notices.deliver({ _tag: "NoticeRetracted", id: "a" });
    notices.deliver({ _tag: "NoticeRetracted", id: "a" });
    notices.deliver({ _tag: "NoticeRetracted", id: "unknown" });
    expect(closed).toEqual(["a"]);
    notices.stop();
  });
  test("a retraction dismisses the matching in-app notification", () => {
    const dismissed: string[] = [];
    const { notices } = surface({
      native: false,
      retractInApp: (id) => dismissed.push(id),
    });
    notices.deliver(notice("a"));
    notices.deliver({ _tag: "NoticeRetracted", id: "a" });
    expect(dismissed).toEqual(["a"]);
    notices.stop();
  });
  test.each([
    "throw",
    "failed event",
  ])("legacy native dispatch falls back once after a %s", async (failure) => {
    const shown: string[] = [];
    const displayed = Promise.withResolvers<void>();
    const log = spyOn(console, "error").mockImplementation(() => undefined);
    const window = {
      isVisible: () => false,
      webContents: { getURL: () => "/mail", isLoadingMainFrame: () => false },
    } as BrowserWindow;
    const notification = nativeNotice(() => {
      if (failure === "throw") {
        throw new Error("notification unavailable");
      }
    });
    const shownFile = join(
      mkdtempSync(join(tmpdir(), "notices-")),
      "shown.json"
    );
    const { notices } = surface({
      window: () => window,
      shownFile,
      createNative: () => notification,
      deliverInApp: ({ id }) => {
        shown.push(id);
        displayed.resolve();
      },
    });
    try {
      const frame = notice("fallback");
      notices.deliver(frame);
      notices.deliver(frame);
      expect(existsSync(shownFile)).toBe(false);
      if (failure === "failed event") {
        notification.emit("failed", {}, "notification unavailable");
      }
      await displayed.promise;
      notices.deliver(frame);
      expect(shown).toEqual(["fallback"]);
      expect(JSON.parse(readFileSync(shownFile, "utf8"))).toEqual(["fallback"]);
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      notices.stop();
      log.mockRestore();
    }
  });

  test.each([
    "window closes",
    "renderer reloads",
    "feed stops",
    "feed retracts the claimed and queued notices",
    "native dispatch throws",
    "native dispatch emits failed",
  ])("releases a won claim when the %s", async (scenario) => {
    const stopping = scenario === "feed stops";
    const retracting = scenario.startsWith("feed retracts");
    const windowCloses = scenario === "window closes";
    const reloads = scenario === "renderer reloads";
    const unavailable = windowCloses || reloads;
    let loading = false;
    const nativeFails = scenario.startsWith("native dispatch");
    const actions: [string, string, string][] = [];
    const shown: string[] = [];
    const completed = Promise.withResolvers<void>();
    const claiming = Promise.withResolvers<void>();
    const retracted = Promise.withResolvers<string>();
    const skippedReplay = Promise.withResolvers<void>();
    const replayed = Promise.withResolvers<void>();
    const settled = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Response>();
    const availableWindow = {
      isVisible: () => true,
      isFocused: () => false,
      webContents: { getURL: () => "/mail", isLoadingMainFrame: () => loading },
    } as BrowserWindow;
    let window: BrowserWindow | null = availableWindow;
    let claimAttempts = 0;
    const offer: Notice = {
      ...notice("closed-window"),
      delivery: nativeFails ? "native" : "inApp",
      inApp: !nativeFails,
      offered: true,
      reason: nativeFails ? "keyword" : "mention",
    };
    const control = { ...notice("control"), offered: retracting || undefined };
    const queued = { ...offer, id: "retracted-while-queued" };
    const skippedReplayControl = notice("skipped-replay-control");
    const replayControl = notice("replay-control");
    const stream = new TransformStream<Uint8Array, Uint8Array>();
    const writer = stream.writable.getWriter();
    const send = (frame: NoticeFrame) =>
      writer.write(
        new TextEncoder().encode(
          `id: ${frame.id}\nevent: notice\ndata: ${encodeNoticeFrame(frame)}\n\n`
        )
      );
    const fetchNotice = (
      input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1]
    ) => {
      const path = new URL(String(input)).pathname;
      if (init?.method !== "POST") {
        return Promise.resolve(
          new Response(stream.readable, {
            headers: { "content-type": "text/event-stream" },
          })
        );
      }
      const { id, clientId } = JSON.parse(String(init.body));
      actions.push([path, id, clientId]);
      if (path !== NOTICE_CLAIM_PATH && id === offer.id) {
        settled.resolve();
      }
      if (path === NOTICE_ACK_PATH && id === control.id) {
        completed.resolve();
      }
      if (path === NOTICE_RELEASE_PATH) {
        if (stopping) {
          completed.resolve();
          return Promise.resolve(Response.json(true));
        }
        if (retracting) {
          return Promise.resolve(Response.json(true));
        }
        send(offer)
          .then(() => send(offer))
          .then(() => send(control))
          .catch(completed.reject);
      } else if (path === NOTICE_CLAIM_PATH && id === offer.id) {
        claimAttempts += 1;
        claiming.resolve();
        if (stopping || retracting) {
          return response.promise;
        }
        if (claimAttempts === 1) {
          if (windowCloses) {
            window = null;
          }
          loading = reloads;
        }
      }
      return Promise.resolve(Response.json(true));
    };
    const request = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(fetchNotice, { preconnect: fetch.preconnect })
    );
    const log = spyOn(console, "error").mockImplementation(() => undefined);
    const { notices } = surface({
      jar: Promise.resolve({
        header: () => "",
        merge: () => undefined,
        onChange: () => () => undefined,
      } as unknown as CookieJar),
      window: () => window,
      deliverInApp: ({ id }) => shown.push(id),
      retractInApp: (id) => {
        if (id === "retraction-barrier") {
          retracted.resolve(id);
        }
      },
      createNative: ({ id }) => {
        const notification = nativeNotice(() => {
          if (id === offer.id && scenario === "native dispatch throws") {
            throw new Error("notification unavailable");
          }
          if (id === offer.id && nativeFails) {
            queueMicrotask(() =>
              notification.emit("failed", {}, "notification unavailable")
            );
            return;
          }
          shown.push(id);
          if (id === control.id && control.offered) {
            queueMicrotask(() => notification.emit("show"));
          } else if (id === skippedReplayControl.id) {
            skippedReplay.resolve();
          } else if (id === replayControl.id) {
            replayed.resolve();
          } else {
            completed.resolve();
          }
        });
        return notification;
      },
    });
    try {
      await send(offer);
      await claiming.promise;
      if (stopping) {
        notices.stop();
        response.resolve(Response.json(true));
      }
      if (retracting) {
        await send(queued);
        await send(control);
        await send({ _tag: "NoticeRetracted", id: queued.id });
        await send({ _tag: "NoticeRetracted", id: offer.id });
        for (let index = 0; index < 200; index += 1) {
          await send({ _tag: "NoticeRetracted", id: `later-${index}` });
        }
        await send({ _tag: "NoticeRetracted", id: "retraction-barrier" });
        expect(await retracted.promise).toBe("retraction-barrier");
        expect(shown).toEqual([]);
        expect(actions.map(([path]) => path)).toEqual([NOTICE_CLAIM_PATH]);
        response.resolve(Response.json(true));
      }
      if (reloads) {
        await settled.promise;
        expect(actions.map(([path]) => path)).toEqual([
          NOTICE_CLAIM_PATH,
          NOTICE_RELEASE_PATH,
        ]);
      }
      await completed.promise;
      expect(shown).toEqual(stopping ? [] : [control.id]);
      expect(actions.map(([path, id]) => [path, id])).toEqual([
        [NOTICE_CLAIM_PATH, offer.id],
        [NOTICE_RELEASE_PATH, offer.id],
        ...(retracting
          ? [
              [NOTICE_CLAIM_PATH, control.id],
              [NOTICE_ACK_PATH, control.id],
            ]
          : []),
      ]);
      expect(actions[0]?.[2]).toBe(actions[1]?.[2]);
      if (unavailable) {
        await send(offer);
        await send(skippedReplayControl);
        await skippedReplay.promise;
        expect(claimAttempts).toBe(1);
        window = availableWindow;
        loading = false;
        await send(offer);
        await send(replayControl);
        await replayed.promise;
        expect(shown).toEqual([
          control.id,
          skippedReplayControl.id,
          offer.id,
          replayControl.id,
        ]);
        expect(actions.map(([path]) => path)).toEqual([
          NOTICE_CLAIM_PATH,
          NOTICE_RELEASE_PATH,
          NOTICE_CLAIM_PATH,
          NOTICE_ACK_PATH,
        ]);
      }
    } finally {
      response.resolve(Response.json(false));
      await notices.stop();
      request.mockRestore();
      log.mockRestore();
    }
  });

  test.each([
    "show",
    "fallback",
    "timeout",
    "retract",
  ])("settles an offered native notice after %s", async (scenario) => {
    const offer = { ...notice("offer"), offered: true } as const;
    const paths: string[] = [];
    const inApp: string[] = [];
    const closed: string[] = [];
    const started = Promise.withResolvers<void>();
    const settled = Promise.withResolvers<void>();
    const shownFile = join(
      mkdtempSync(join(tmpdir(), "notices-")),
      "shown.json"
    );
    const stream = new TransformStream<Uint8Array, Uint8Array>();
    const writer = stream.writable.getWriter();
    const send = (frame: Notice) =>
      writer.write(
        new TextEncoder().encode(
          `id: ${frame.id}\nevent: notice\ndata: ${encodeNoticeFrame(frame)}\n\n`
        )
      );
    const fetchNotice = (
      input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1]
    ) => {
      if (init?.method !== "POST") {
        return Promise.resolve(new Response(stream.readable));
      }
      paths.push(new URL(String(input)).pathname);
      return Promise.resolve(Response.json(true));
    };
    const request = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(fetchNotice, { preconnect: fetch.preconnect })
    );
    const log = spyOn(console, "error").mockImplementation(() => undefined);
    const notification = nativeNotice(
      () => {
        started.resolve();
        dispatches += 1;
      },
      () => closed.push(offer.id)
    );
    let dispatches = 0;
    const { notices } = surface({
      jar: Promise.resolve({
        header: () => "",
        merge: () => undefined,
        onChange: () => () => undefined,
      } as unknown as CookieJar),
      shownFile,
      window: () =>
        ({
          isVisible: () => false,
          webContents: {
            getURL: () => "/mail",
            isLoadingMainFrame: () => false,
          },
        }) as BrowserWindow,
      deliverInApp: ({ id }) => {
        if (id === "control") {
          settled.resolve();
        } else {
          inApp.push(id);
        }
      },
      createNative: () => notification,
    });
    try {
      const displayed = scenario === "show" || scenario === "fallback";
      await send(offer);
      await started.promise;
      expect(paths).toEqual([NOTICE_CLAIM_PATH]);
      expect(existsSync(shownFile)).toBe(false);
      notices.deliver(offer);
      if (scenario === "show") {
        notification.emit("show");
      } else if (scenario === "fallback" || scenario === "retract") {
        if (scenario === "retract") {
          notices.deliver({ _tag: "NoticeRetracted", id: offer.id });
        }
        notification.emit("failed", {}, "notification unavailable");
      }
      if (!displayed) {
        await send(offer);
      }
      await send({ ...notice("control"), delivery: "inApp", inApp: true });
      await settled.promise;
      if (scenario === "timeout") {
        notification.emit("show");
      }
      expect(paths).toEqual([
        NOTICE_CLAIM_PATH,
        ...(displayed ? [NOTICE_ACK_PATH] : []),
        ...(scenario === "retract" ? [NOTICE_RELEASE_PATH] : []),
      ]);
      expect(dispatches).toBe(1);
      expect(JSON.parse(readFileSync(shownFile, "utf8"))).toEqual(
        displayed ? [offer.id, "control"] : ["control"]
      );
      expect(inApp).toEqual(scenario === "fallback" ? [offer.id] : []);
      expect(closed).toEqual(scenario === "retract" ? [offer.id] : []);
      expect(notification.listenerCount("show")).toBe(0);
      expect(notification.listenerCount("failed")).toBe(0);
    } finally {
      notices.stop();
      request.mockRestore();
      log.mockRestore();
    }
  });
});

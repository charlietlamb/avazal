import { expect, spyOn, test } from "bun:test";
import { EventEmitter } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  NOTICE_ACK_PATH,
  NOTICE_CLAIM_PATH,
  NOTICE_OFFERS_PATH,
} from "@avazal/schema/api/chat/notices";
import { encodeNoticeFrame } from "@avazal/schema/chat/notices/notice";
import { openCookieJar } from "./auth/cookie-jar";
import { startNotices } from "./notices";

test("an account switch drops an in-flight notice and starts a fresh feed", async () => {
  const shown: string[] = [];
  const requests: [string, string | null, string | null][] = [];
  const eventsPath = NOTICE_OFFERS_PATH.split("?")[0];
  const firstClaim = Promise.withResolvers<void>();
  const firstResponse = Promise.withResolvers<Response>();
  const nextFeed = Promise.withResolvers<void>();
  const settled = Promise.withResolvers<void>();
  const senders = new Map<string, (id: string) => void>();
  const dir = mkdtempSync(join(tmpdir(), "notices-session-"));
  const jar = await openCookieJar(join(dir, "session.bin"), {
    available: async () => false,
    decrypt: async () => "",
    encrypt: async () => Buffer.alloc(0),
  });
  const firstCookie = "session_token=first";
  const nextCookie = "session_token=next";
  jar.merge([firstCookie]);
  const fetchNotice: typeof fetch = Object.assign(
    (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const headers = new Headers(init?.headers);
      const cookie = headers.get("cookie");
      requests.push([path, cookie, headers.get("last-event-id")]);
      if (path === NOTICE_CLAIM_PATH && cookie === firstCookie) {
        firstClaim.resolve();
        return firstResponse.promise;
      }
      if (path === NOTICE_ACK_PATH) {
        settled.resolve();
      }
      if (init?.method === "POST") {
        return Promise.resolve(Response.json(true));
      }
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          senders.set(cookie ?? "", (id) => {
            const data = encodeNoticeFrame({
              id,
              reason: "dm",
              title: id,
              body: "look",
              path: "/chat",
              place: null,
              delivery: "native",
              offered: true,
              at: new Date(0),
            });
            controller.enqueue(
              new TextEncoder().encode(
                `id: cursor-${id}\nevent: notice\ndata: ${data}\n\n`
              )
            );
          });
          if (cookie === firstCookie) {
            senders.get(firstCookie)?.("first");
          } else {
            nextFeed.resolve();
          }
        },
      });
      return Promise.resolve(new Response(body));
    },
    { preconnect: fetch.preconnect }
  );
  const request = spyOn(globalThis, "fetch").mockImplementation(fetchNotice);
  const notices = startNotices({
    apiUrl: "http://127.0.0.1:9",
    jar: Promise.resolve(jar),
    native: true,
    shownFile: join(dir, "shown.json"),
    window: () => null,
    deliverInApp: () => undefined,
    retractInApp: () => undefined,
    createNative: ({ id }) => {
      const emitter = new EventEmitter();
      return Object.assign(emitter, {
        close: () => undefined,
        show: () => {
          shown.push(id);
          emitter.emit("show");
        },
      });
    },
  });

  try {
    await firstClaim.promise;
    jar.merge([nextCookie]);
    await nextFeed.promise;
    firstResponse.resolve(
      Response.json(true, { headers: { "set-cookie": "first_only=stale" } })
    );
    senders.get(nextCookie)?.("next");
    await settled.promise;
    expect(shown).toEqual(["next"]);
    expect(jar.header()).toBe(nextCookie);
    expect(requests).toEqual([
      [eventsPath, firstCookie, null],
      [NOTICE_CLAIM_PATH, firstCookie, null],
      [eventsPath, nextCookie, null],
      [NOTICE_CLAIM_PATH, nextCookie, null],
      [NOTICE_ACK_PATH, nextCookie, null],
    ]);
  } finally {
    firstResponse.resolve(Response.json(false));
    await notices.stop();
    request.mockRestore();
  }
});

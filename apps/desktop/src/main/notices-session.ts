import { NOTICE_OFFERS_PATH } from "@avazal/schema/api/chat/notices";
import { makeNoticeClaim, noticeFeed } from "@avazal/schema/chat/notices/feed";
import { Deferred, Effect, Stream } from "effect";
import { absorbCookies, apiHeaders, sessionIdentity } from "./auth/api-session";
import type { CookieJar } from "./auth/cookie-jar";

export type NoticeSession = ReturnType<typeof makeNoticeClaim> & {
  readonly current: () => boolean;
};

export const noticeSessionFeed = (
  apiUrl: string,
  openingJar: Promise<CookieJar>,
  wake: Stream.Stream<void>
) =>
  Stream.unwrapScoped(
    Effect.gen(function* () {
      const jar = yield* Effect.promise(() => openingJar);
      const changed = yield* Deferred.make<void>();
      const identity = sessionIdentity(jar.header());
      let active = true;
      const current = () => {
        if (active && sessionIdentity(jar.header()) !== identity) {
          active = false;
          Effect.runSync(Deferred.succeed(changed, undefined));
        }
        return active;
      };
      yield* Effect.acquireRelease(
        Effect.sync(() => jar.onChange(current)),
        (unsubscribe) => Effect.sync(unsubscribe)
      );
      const request = async (path: string, init: RequestInit) => {
        if (!current()) {
          return new Response(null, { status: 401 });
        }
        const response = await fetch(new URL(path, apiUrl), {
          ...init,
          headers: { ...apiHeaders(jar), ...init.headers },
          cache: "no-store",
        });
        if (current()) {
          absorbCookies(jar, response);
          if (current()) {
            return response;
          }
        }
        response.body?.cancel().catch(() => undefined);
        return new Response(null, { status: 401 });
      };
      const session: NoticeSession = { ...makeNoticeClaim(request), current };
      const connect = (lastEventId: string | null, signal: AbortSignal) =>
        request(NOTICE_OFFERS_PATH, {
          headers: {
            accept: "text/event-stream",
            ...(lastEventId === null ? {} : { "last-event-id": lastEventId }),
          },
          signal,
        });
      return noticeFeed({ connect, wake }).pipe(
        Stream.map((frame) => ({ frame, session })),
        Stream.interruptWhenDeferred(changed)
      );
    })
  ).pipe(Stream.forever);

import { Clock, Effect, Schema, type Stream } from "effect";
import {
  NOTICE_ACK_PATH,
  NOTICE_CLAIM_PATH,
  NOTICE_LEASE_MS,
  NOTICE_RELEASE_PATH,
} from "../../api/chat/notices";
import { type FeedOptions, sseFeed } from "../../http/sse-feed";
import { decodeNoticeFrame, NOTICE_EVENT, type NoticeFrame } from "./notice";

export const noticeFeed = (options: FeedOptions): Stream.Stream<NoticeFrame> =>
  sseFeed(options, { event: NOTICE_EVENT, decode: decodeNoticeFrame });

const decodeClaim = Schema.decodeUnknownSync(Schema.Boolean);
const CLAIM_TIMEOUT_MS = 3000;

export const makeNoticeClaim = (
  send: (path: string, init: RequestInit) => Promise<Response>
) => {
  const clientId = crypto.randomUUID();
  const post = (path: string, id: string) =>
    Effect.tryPromise(async (signal) => {
      const response = await send(path, {
        body: JSON.stringify({ id, clientId }),
        headers: { "content-type": "application/json" },
        method: "POST",
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(CLAIM_TIMEOUT_MS),
        ]),
      });
      if (response.status >= 500) {
        throw new Error(`Notice claim failed: ${response.status}`);
      }
      return response.ok && decodeClaim(await response.json());
    }).pipe(
      Effect.retry({ times: 1 }),
      Effect.orElseSucceed(() => false)
    );
  return {
    acknowledge: (id: string) => post(NOTICE_ACK_PATH, id),
    claim: (id: string) =>
      Effect.gen(function* () {
        const started = yield* Clock.currentTimeMillis;
        return (
          (yield* post(NOTICE_CLAIM_PATH, id)) &&
          (yield* Clock.currentTimeMillis) - started < NOTICE_LEASE_MS
        );
      }),
    release: (id: string) => post(NOTICE_RELEASE_PATH, id),
  };
};

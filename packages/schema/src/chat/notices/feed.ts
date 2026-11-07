import { Data, Duration, Effect, Option, Ref, Schedule, Stream } from "effect";
import { decodeNoticeFrame, NOTICE_EVENT, type Notice } from "./notice";

export class NoticeFeedLost extends Data.TaggedError("NoticeFeedLost")<{
  readonly reason: string;
}> {}

export interface NoticeFeedOptions {
  readonly connect: (
    lastEventId: string | null,
    signal: AbortSignal
  ) => Promise<Response>;
  readonly wake: Stream.Stream<unknown>;
}

interface SseFrame {
  readonly data: string;
  readonly event: string;
  readonly id: string | null;
}

type FeedItem =
  | { readonly _tag: "Beat" }
  | {
      readonly _tag: "Notice";
      readonly id: string | null;
      readonly notice: Notice;
    };

const SILENCE = Duration.seconds(15);
const LEADING_SPACE = /^ /;
const BEAT: FeedItem = { _tag: "Beat" };

export const RECONNECT = Schedule.exponential("100 millis").pipe(
  Schedule.union(Schedule.spaced("30 seconds")),
  Schedule.jittered
);

export const parseSse = (block: string): SseFrame | null => {
  let event = "message";
  let id: string | null = null;
  const data: string[] = [];
  for (const line of block.split("\n")) {
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value =
      colon === -1 ? "" : line.slice(colon + 1).replace(LEADING_SPACE, "");
    if (field === "event") {
      event = value;
    } else if (field === "id") {
      id = value;
    } else if (field === "data") {
      data.push(value);
    }
  }
  return data.length === 0 ? null : { event, id, data: data.join("\n") };
};

const itemsOf = (block: string): readonly FeedItem[] => {
  const frame = parseSse(block);
  if (frame === null || frame.event !== NOTICE_EVENT) {
    return [BEAT];
  }
  return Option.match(decodeNoticeFrame(frame.data), {
    onNone: () => [BEAT],
    onSome: (notice) => [BEAT, { _tag: "Notice", id: frame.id, notice }],
  });
};

const blocks = (body: ReadableStream<Uint8Array>) =>
  Stream.fromReadableStream({
    evaluate: () => body,
    onError: (cause) => new NoticeFeedLost({ reason: String(cause) }),
  }).pipe(
    Stream.decodeText(),
    Stream.mapAccum("", (pending, chunk) => {
      const parts = (pending + chunk).replaceAll("\r\n", "\n").split("\n\n");
      return [parts.pop() ?? "", parts];
    }),
    Stream.flattenIterables
  );

const connection = (
  options: NoticeFeedOptions,
  lastId: Ref.Ref<string | null>
) =>
  Stream.unwrapScoped(
    Effect.gen(function* () {
      const abort = yield* Effect.acquireRelease(
        Effect.sync(() => new AbortController()),
        (controller) => Effect.sync(() => controller.abort())
      );
      const since = yield* Ref.get(lastId);
      const response = yield* Effect.tryPromise({
        try: () => options.connect(since, abort.signal),
        catch: (cause) => new NoticeFeedLost({ reason: String(cause) }),
      });
      if (!response.ok || response.body === null) {
        return yield* new NoticeFeedLost({
          reason: `status ${response.status}`,
        });
      }
      return blocks(response.body).pipe(Stream.mapConcat(itemsOf));
    })
  );

const woken = (wake: Stream.Stream<unknown>) =>
  wake.pipe(
    Stream.take(1),
    Stream.flatMap(() => Stream.fail(new NoticeFeedLost({ reason: "woken" })))
  );

export const noticeFeed = (options: NoticeFeedOptions): Stream.Stream<Notice> =>
  Stream.unwrap(
    Effect.map(Ref.make<string | null>(null), (lastId) =>
      Stream.merge(connection(options, lastId), woken(options.wake), {
        haltStrategy: "either",
      }).pipe(
        Stream.timeoutFail(
          () => new NoticeFeedLost({ reason: "silent" }),
          SILENCE
        ),
        Stream.concat(Stream.fail(new NoticeFeedLost({ reason: "closed" }))),
        Stream.retry(RECONNECT),
        Stream.tap((item) =>
          item._tag === "Notice" && item.id !== null
            ? Ref.set(lastId, item.id)
            : Effect.void
        ),
        Stream.filterMap((item) =>
          item._tag === "Notice" ? Option.some(item.notice) : Option.none()
        ),
        Stream.orDie
      )
    )
  );

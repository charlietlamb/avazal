import { Data, Duration, Effect, Option, Ref, Schedule, Stream } from "effect";
import { parseSse, sseBlocks } from "./sse";

export class FeedLost extends Data.TaggedError("FeedLost")<{
  readonly reason: string;
}> {}

export interface FeedOptions {
  readonly connect: (
    lastEventId: string | null,
    signal: AbortSignal
  ) => Promise<Response>;
  readonly wake: Stream.Stream<unknown>;
}

export interface FeedFormat<A> {
  readonly decode: (data: string) => Option.Option<A>;
  readonly event: string;
}

type FeedItem<A> =
  | { readonly _tag: "Beat" }
  | { readonly _tag: "Cursor"; readonly id: string }
  | { readonly _tag: "Item"; readonly item: A };

const SILENCE = Duration.seconds(15);
const BEAT = { _tag: "Beat" } as const;

const RECONNECT = Schedule.exponential("100 millis").pipe(
  Schedule.union(Schedule.spaced("30 seconds")),
  Schedule.jittered
);

const itemsOf =
  <A>(format: FeedFormat<A>) =>
  (block: string): readonly FeedItem<A>[] => {
    const frame = parseSse(block);
    if (frame === null) {
      return [BEAT];
    }
    const decoded =
      frame.event === format.event ? format.decode(frame.data) : Option.none();
    return [
      BEAT,
      ...(frame.id === null ? [] : [{ _tag: "Cursor", id: frame.id } as const]),
      ...Option.match(decoded, {
        onNone: () => [],
        onSome: (item) => [{ _tag: "Item", item } as const],
      }),
    ];
  };

const connection = <A>(
  options: FeedOptions,
  format: FeedFormat<A>,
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
        catch: (cause) => new FeedLost({ reason: String(cause) }),
      });
      if (!response.ok || response.body === null) {
        return yield* new FeedLost({ reason: `status ${response.status}` });
      }
      const body = response.body;
      return sseBlocks(
        Stream.fromReadableStream({
          evaluate: () => body,
          onError: (cause) => new FeedLost({ reason: String(cause) }),
        })
      ).pipe(Stream.mapConcat(itemsOf(format)));
    })
  );

const woken = (wake: Stream.Stream<unknown>) =>
  wake.pipe(
    Stream.take(1),
    Stream.flatMap(() => Stream.fail(new FeedLost({ reason: "woken" })))
  );

export const sseFeed = <A>(
  options: FeedOptions,
  format: FeedFormat<A>
): Stream.Stream<A> =>
  Stream.unwrap(
    Effect.map(Ref.make<string | null>(null), (lastId) =>
      Stream.merge(connection(options, format, lastId), woken(options.wake), {
        haltStrategy: "either",
      }).pipe(
        Stream.timeoutFail(() => new FeedLost({ reason: "silent" }), SILENCE),
        Stream.concat(Stream.fail(new FeedLost({ reason: "closed" }))),
        Stream.retry(RECONNECT),
        Stream.tap((item) =>
          item._tag === "Cursor" ? Ref.set(lastId, item.id) : Effect.void
        ),
        Stream.filterMap((item) =>
          item._tag === "Item" ? Option.some(item.item) : Option.none()
        ),
        Stream.orDie
      )
    )
  );

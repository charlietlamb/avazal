import { parseSse, sseBlocks } from "@avazal/harnesses/schema/sse";
import {
  Clock,
  Data,
  Duration,
  Effect,
  Option,
  Random,
  Ref,
  Stream,
} from "effect";
import { backoffDelay, retryAfterMs } from "./backoff";

export class FeedLost extends Data.TaggedError("FeedLost")<{
  readonly reason: string;
  readonly retryAfterMs?: number | null;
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
const STABLE = Duration.seconds(30);
const WAKE_COOLDOWN_MS = Duration.toMillis("6 seconds");
const BEAT = { _tag: "Beat" } as const;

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
        return yield* new FeedLost({
          reason: `status ${response.status}`,
          retryAfterMs: retryAfterMs(response),
        });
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

const woken = (wake: Stream.Stream<unknown>, lastWake: Ref.Ref<number>) =>
  wake.pipe(
    Stream.filterEffect(() =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(lastWake, (previous) =>
          now >= previous + WAKE_COOLDOWN_MS ? [true, now] : [false, previous]
        )
      )
    ),
    Stream.take(1),
    Stream.flatMap(() => Stream.fail(new FeedLost({ reason: "woken" })))
  );

const backOff = (attempts: Ref.Ref<number>, openedAt: number, lost: FeedLost) =>
  Effect.gen(function* () {
    if (lost.reason === "woken") {
      return;
    }
    const now = yield* Clock.currentTimeMillis;
    if (now - openedAt >= Duration.toMillis(STABLE)) {
      yield* Ref.set(attempts, 0);
    }
    const attempt = yield* Ref.getAndUpdate(attempts, (count) => count + 1);
    yield* Effect.sleep(
      backoffDelay(attempt, yield* Random.next, lost.retryAfterMs)
    );
  });

export const sseFeed = <A>(
  options: FeedOptions,
  format: FeedFormat<A>
): Stream.Stream<A> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const lastId = yield* Ref.make<string | null>(null);
      const attempts = yield* Ref.make(0);
      const lastWake = yield* Ref.make(Number.NEGATIVE_INFINITY);
      const session = Stream.unwrap(
        Effect.map(Clock.currentTimeMillis, (openedAt) =>
          Stream.merge(
            connection(options, format, lastId),
            woken(options.wake, lastWake),
            { haltStrategy: "either" }
          ).pipe(
            Stream.timeoutFail(
              () => new FeedLost({ reason: "silent" }),
              SILENCE
            ),
            Stream.concat(Stream.fail(new FeedLost({ reason: "closed" }))),
            Stream.catchAll((lost) =>
              Stream.execute(backOff(attempts, openedAt, lost))
            )
          )
        )
      );
      return Stream.forever(session).pipe(
        Stream.tap((item) =>
          item._tag === "Cursor" ? Ref.set(lastId, item.id) : Effect.void
        ),
        Stream.filterMap((item) =>
          item._tag === "Item" ? Option.some(item.item) : Option.none()
        )
      );
    })
  );

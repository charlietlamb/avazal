import { parseSse, type SseFrame, sseBlocks } from "@avazal/schema/http/sse";
import type { HttpClientRequest } from "@effect/platform";
import { type Duration, Effect, Option, Ref, Schedule, Stream } from "effect";
import type { Framed } from "./harness";
import {
  HarnessError,
  harnessError,
  isRetryable,
  vendorWait,
} from "./harness-error";
import type { VendorHttp } from "./vendor-http";

const RECONNECT = Schedule.exponential("1 second").pipe(
  Schedule.union(Schedule.spaced("30 seconds")),
  Schedule.jittered,
  Schedule.intersect(vendorWait),
  Schedule.whileInput(isRetryable)
);

export type Decoded = readonly Framed[] | HarnessError;

type Decoding = Decoded | Effect.Effect<readonly Framed[], HarnessError>;

const framesOf = (decoded: Decoding) => {
  if (decoded instanceof HarnessError) {
    return Stream.fail(decoded);
  }
  return Effect.isEffect(decoded)
    ? Stream.fromIterableEffect(decoded)
    : Stream.fromIterable(decoded);
};

export interface SseOptions {
  readonly cursor: Option.Option<string>;
  readonly decode: () => (frame: SseFrame) => Decoding;
  readonly reconnect?: Schedule.Schedule<unknown, HarnessError>;
  readonly replay?: (
    cursor: Option.Option<string>
  ) => Stream.Stream<Framed, HarnessError>;
  readonly request: (
    cursor: Option.Option<string>
  ) => HttpClientRequest.HttpClientRequest;
  readonly silence: Duration.DurationInput;
}

const ended = (framed: Framed) => framed.end === true;

export const sseFrames = (
  http: VendorHttp,
  options: SseOptions
): Stream.Stream<Framed, HarnessError> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const cursor = yield* Ref.make(options.cursor);
      const dropped = () =>
        harnessError("unavailable", `${http.vendor} stream dropped`);

      const connection = Stream.unwrapScoped(
        Effect.gen(function* () {
          const from = yield* Ref.get(cursor);
          const response = yield* http.open(options.request(from));
          const decode = options.decode();
          const live = sseBlocks(
            response.stream.pipe(Stream.mapError(dropped))
          ).pipe(
            Stream.timeoutFail(dropped, options.silence),
            Stream.filterMap((block) => Option.fromNullable(parseSse(block))),
            Stream.flatMap((frame) => framesOf(decode(frame))),
            Stream.concat(Stream.fail(dropped()))
          );
          const replayed = options.replay?.(from) ?? Stream.empty;
          return Stream.concat(replayed, live).pipe(Stream.takeUntil(ended));
        })
      );

      return connection.pipe(
        Stream.retry(options.reconnect ?? RECONNECT),
        Stream.tap((framed) =>
          Option.match(framed.cursor, {
            onNone: () => Effect.void,
            onSome: (next) => Ref.set(cursor, Option.some(next)),
          })
        )
      );
    })
  );

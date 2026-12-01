import type { ChatHintSignal } from "@avazal/chat/services/chat-hints";
import { Chunk, Effect, identity, Option, Ref, Stream } from "effect";
import { liveStream } from "../../http/hint-stream";
import type { SharedObjectsShape } from "./shared-objects";
import type { SharedVisit } from "./shared-standing";

const RECHECK = "25 seconds";
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;

const FILE_CHANGED = "event: file.changed";

export const sharedEventStream = (
  objects: SharedObjectsShape,
  { reach: { place } }: SharedVisit,
  signals: Stream.Stream<ChatHintSignal>,
  stillVisible: Effect.Effect<boolean>
) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const cursor = yield* Ref.make(yield* objects.eventHead(place));
      const changedThrough = (through: Option.Option<number>) =>
        Effect.gen(function* () {
          const after = yield* Ref.get(cursor);
          const head = yield* Option.match(through, {
            onNone: () => objects.eventHead(place),
            onSome: Effect.succeed,
          });
          if (head <= after) {
            return Option.none();
          }
          yield* Ref.set(cursor, head);
          const changed = yield* objects.fileChanged(place, after, head);
          return changed
            ? Option.some(
                `${FILE_CHANGED}\ndata: ${JSON.stringify({ fileId: place.fileId })}`
              )
            : Option.none();
        });
      const triggers = Stream.merge(
        signals.pipe(
          Stream.filterMap((signal) => {
            if (signal._tag === "Resync") {
              return Option.some(Option.none<number>());
            }
            return signal._tag === "Changed" &&
              signal.workspaceId === place.workspaceId
              ? Option.some(Option.some(signal.seq))
              : Option.none();
          }),
          Stream.groupedWithin(COALESCE_LIMIT, COALESCE_WINDOW),
          Stream.filterMap(Chunk.last)
        ),
        Stream.tick(RECHECK).pipe(Stream.as(Option.none<number>()))
      );
      const lines = triggers.pipe(
        Stream.mapEffect((through) =>
          Effect.flatMap(stillVisible, (visible) =>
            visible
              ? Effect.map(changedThrough(through), Option.some)
              : Effect.succeedNone
          )
        ),
        Stream.takeWhile(Option.isSome),
        Stream.filterMap(identity),
        Stream.filterMap(identity)
      );
      return liveStream(lines, Effect.succeed("valid"));
    })
  );

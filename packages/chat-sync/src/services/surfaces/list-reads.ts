import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import { ChatHints } from "@avazal/chat/services/chat-hints";
import { Context, Duration, Effect, Layer, Stream } from "effect";
import type { WriteError } from "../writes/write-context";
import { makeFreshReads } from "./fresh-reads";

const LIST_READ_TTL = Duration.seconds(30);

const makeListReads = makeFreshReads<TaskContent, WriteError>(LIST_READ_TTL);

export class ListReads extends Context.Tag("@avazal/chat-sync/ListReads")<
  ListReads,
  Effect.Effect.Success<typeof makeListReads>
>() {}

export const ListReadsLive = Layer.scoped(
  ListReads,
  Effect.gen(function* () {
    const reads = yield* makeListReads;
    const signals = yield* (yield* ChatHints).subscribeAll;
    yield* signals.pipe(
      Stream.runForEach((signal) => {
        switch (signal._tag) {
          case "CanvasActivity":
            return reads.changed(signal.fileId, signal.memberId);
          case "Resync":
            return reads.forgetAll;
          default:
            return Effect.void;
        }
      }),
      Effect.forkScoped
    );
    return reads;
  })
);

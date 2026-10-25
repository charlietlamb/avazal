import { expect } from "bun:test";
import type { ChatHintSignal } from "@avazal/chat/chat-hints";
import { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Fiber, Stream, TestClock } from "effect";
import { chatEventStream } from "../src/routes/chat/events";

const mine = ChatWorkspaceId.make("chws_mine");
const theirs = ChatWorkspaceId.make("chws_theirs");

it.effect(
  "the chat stream coalesces per workspace, drops hidden workspaces and names resync",
  () =>
    Effect.gen(function* () {
      const signals: readonly ChatHintSignal[] = [
        { _tag: "Changed", workspaceId: mine, seq: 3 },
        { _tag: "Changed", workspaceId: theirs, seq: 9 },
        { _tag: "Changed", workspaceId: mine, seq: 4 },
        { _tag: "Resync" },
      ];
      const output = yield* Effect.fork(
        Stream.runCollect(
          chatEventStream(
            Stream.fromIterable(signals).pipe(Stream.concat(Stream.never)),
            (workspaceId) => Effect.succeed(workspaceId === mine),
            Effect.succeed(true)
          ).pipe(Stream.take(4))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        ": ping\n\n",
        'data: {"workspaceId":"chws_mine","seq":4}\n\n',
        "event: resync\ndata: {}\n\n",
      ]);
    })
);

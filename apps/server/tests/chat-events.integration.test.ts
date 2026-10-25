import { expect } from "bun:test";
import { ChatStore } from "@avazal/chat/chat-store";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { id } from "@avazal/testing/chat-board-builders";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../src/app";
import {
  ChatApiHarness,
  conversationNamed,
  signedIn,
  signedInWithBoard,
} from "./chat-read-harness";

const API = "http://127.0.0.1:3003";

interface StoredEvent {
  readonly event: { readonly _tag: string };
  readonly seq: number;
}

const react = (workspaceId: ChatWorkspaceId, emoji: string) =>
  Effect.flatMap(ChatStore, (store) =>
    store.apply(workspaceId, [
      {
        _tag: "ReactionAdded",
        conversationId: id("C0GENERAL"),
        messageId: id("1.000000"),
        emoji,
        memberId: id("U0MAYA"),
      },
    ])
  );

const openStream = (cookie: string) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    const response = yield* Effect.promise(async () =>
      fetch(new Request(`${API}/v1/chat/events`, { headers: { cookie } }))
    );
    const reader = response.body?.getReader();
    if (reader === undefined) {
      return yield* Effect.dieMessage("no stream body");
    }
    yield* Effect.addFinalizer(() =>
      Effect.promise(() => reader.cancel()).pipe(Effect.ignore)
    );
    const decoder = new TextDecoder();
    let buffer = "";
    const frame = async (): Promise<string> => {
      const end = buffer.indexOf("\n\n");
      if (end >= 0) {
        const found = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        return found === ": ping" ? frame() : found;
      }
      const chunk = await reader.read();
      if (chunk.value === undefined) {
        return "";
      }
      buffer += decoder.decode(chunk.value);
      return frame();
    };
    const next = Effect.promise(frame);
    return { status: response.status, next };
  });

it.live(ChatApiHarness, 60_000)("chat events", (it) => {
  it.effect("the feed pages after a seq and picks up a new apply", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-feed");
      const path = (after: number) =>
        `/v1/chat/events/list?workspaceId=${workspaceId}&after=${after}`;
      const all = yield* call(path(0));
      expect(all.status).toBe(200);
      const seqs = all.body.events.map((event: StoredEvent) => event.seq);
      expect(seqs).toEqual(
        Array.from({ length: seqs.length }, (_, index) => index + 1)
      );
      const last = seqs.at(-1) ?? 0;
      const general = yield* conversationNamed(call, workspaceId, "general");
      expect((yield* call(path(last))).body).toEqual({ events: [] });
      yield* react(workspaceId, "tada");
      const fresh = yield* call(path(last));
      expect(
        fresh.body.events.map(
          (event: StoredEvent & { conversationId: string | null }) => [
            event.seq,
            event.event,
          ]
        )
      ).toEqual([
        [
          last + 1,
          {
            _tag: "reactions.changed",
            conversationId: general,
            messageId: "1.000000",
          },
        ],
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("the stream connects, then sends a hint after a store apply", () =>
    Effect.gen(function* () {
      const { call, session, workspaceId } =
        yield* signedInWithBoard("chat-sse");
      const stranger = yield* signedIn("chat-sse-stranger");
      const feed = yield* call(
        `/v1/chat/events/list?workspaceId=${workspaceId}&after=0`
      );
      const events: readonly StoredEvent[] = feed.body.events;
      const last = events.at(-1)?.seq ?? 0;
      const stream = yield* openStream(session.jar.header());
      expect(stream.status).toBe(200);
      expect(yield* stream.next).toBe(": connected\nretry: 3000");
      const other = yield* openStream(stranger.session.jar.header());
      expect(yield* other.next).toBe(": connected\nretry: 3000");
      yield* react(workspaceId, "rocket");
      expect(yield* stream.next).toBe(
        `data: ${JSON.stringify({ workspaceId, seq: last + 1 })}`
      );
      const silent = yield* other.next.pipe(
        Effect.timeout("1 second"),
        Effect.option
      );
      expect(silent._tag).toBe("None");
    }).pipe(Effect.scoped)
  );
});

import { expect } from "bun:test";
import { ChatSync } from "@avazal/chat-sync/chat-sync";
import { SlackFake } from "@avazal/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { openStream } from "./chat-stream";
import { connectSlack, SLACK } from "./chat-write-harness";

const SUB_SECOND = 1000;

const since = (start: number) =>
  Effect.map(Clock.currentTimeMillis, (now) => now - start);

it.live(ChatApiHarness, 180_000)("chat realtime", (it) => {
  it.effect(
    "a provider message reaches the stream, the feed and the page in under a second",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const { call, conversationOf, session, workspaceId } =
          yield* connectSlack("rt-latency");
        const general = conversationOf(SLACK.general);
        const stream = yield* openStream(session.jar.header());
        expect(yield* stream.next).toBe(": connected\nretry: 3000");
        const before = yield* call(
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=0`
        );
        const after: number = before.body.events.at(-1)?.seq ?? 0;
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "latency probe",
        });

        const start = yield* Clock.currentTimeMillis;
        yield* sync.handle({
          _tag: "ChatIngest",
          workspaceId,
          provider: "slack",
          payload: JSON.stringify(posted.envelope),
        });
        const stored = yield* since(start);
        const hint = yield* stream.next;
        const hinted = yield* since(start);
        const feed = yield* call(
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=${after}`
        );
        const page = yield* call(`/v1/chat/conversations/${general}/messages`);
        const onPage = yield* since(start);

        expect(JSON.parse(hint.replace("data: ", ""))).toEqual({
          workspaceId,
          seq: expect.any(Number),
        });
        expect(
          feed.body.events.map(
            (event: { readonly event: { readonly _tag: string } }) =>
              event.event._tag
          )
        ).toContain("message.upserted");
        expect(
          page.body.messages.map(
            (message: { readonly id: string }) => message.id
          )
        ).toContain(posted.ts);
        expect(hinted - stored).toBeLessThan(SUB_SECOND);
        expect(onPage).toBeLessThan(SUB_SECOND);
        yield* Effect.logInfo("chat realtime latency").pipe(
          Effect.annotateLogs({ stored, hinted, onPage })
        );
      }).pipe(Effect.scoped)
  );
});

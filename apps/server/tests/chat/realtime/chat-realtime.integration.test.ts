import { expect } from "bun:test";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect, Option } from "effect";
import type { ApiCall } from "../../api-client";
import {
  ChatApiHarness,
  conversationNamed,
  signedIn,
  signedInWithBoard,
} from "../chat-read-harness";
import { connectSlack, SLACK, teammate } from "../chat-write-harness";
import { openStream } from "./chat-stream";

const SUB_SECOND = 1000;

interface PresenceJson {
  readonly memberId: string;
  readonly source: string;
  readonly state: string;
}

type Stream = Effect.Effect.Success<ReturnType<typeof openStream>>;

const since = (start: number) =>
  Effect.map(Clock.currentTimeMillis, (now) => now - start);

const silent = (stream: Stream) =>
  Effect.map(
    stream.next.pipe(Effect.timeout("1 second"), Effect.option),
    Option.isNone
  );

const named = (frame: string, event: string) =>
  frame.startsWith(`event: ${event}\n`)
    ? Option.some(JSON.parse(frame.slice(frame.indexOf("data: ") + 6)))
    : Option.none();

const presenceFrom = (stream: Stream, memberId: string) =>
  Effect.gen(function* () {
    for (;;) {
      const presence = Option.flatMap(
        named(yield* stream.next, "presence"),
        (data: { readonly presences: readonly PresenceJson[] }) =>
          Option.fromNullable(
            data.presences.find((entry) => entry.memberId === memberId)
          )
      );
      if (Option.isSome(presence)) {
        return presence.value;
      }
    }
  }).pipe(Effect.timeout("5 seconds"));

const heartbeat = (
  call: ApiCall,
  workspaceId: ChatWorkspaceId,
  watching: readonly string[]
) =>
  Effect.map(
    call("/v1/realtime/heartbeat", {
      method: "POST",
      body: JSON.stringify({ workspaceIds: [workspaceId], watching }),
    }),
    (response): readonly PresenceJson[] =>
      response.body.workspaces.flatMap(
        (entry: { readonly presences: readonly PresenceJson[] }) =>
          entry.presences
      )
  );

const states = (presences: readonly PresenceJson[]) =>
  Object.fromEntries(
    presences.map((presence) => [
      presence.memberId,
      `${presence.state}:${presence.source}`,
    ])
  );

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
        const stream = yield* openStream(
          "/v1/chat/events",
          session.jar.header()
        );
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

        const deliveryId = "Ev0LATENCY";
        const sealedPayload = yield* (yield* ingestPayloads).seal(
          { workspaceId, deliveryId },
          JSON.stringify(posted.envelope)
        );

        const start = yield* Clock.currentTimeMillis;
        yield* sync.handle({
          _tag: "ChatIngest",
          workspaceId,
          provider: "slack",
          deliveryId,
          sealedPayload,
        });
        const stored = yield* since(start);
        const hint = yield* stream.next;
        const hinted = yield* since(start);
        const feed = yield* call(
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=${after}`
        );
        const page = yield* call(`/v1/chat/conversations/${general}/messages`);
        const onPage = yield* since(start);

        const frame = JSON.parse(hint.replace("data: ", ""));
        expect(frame).toMatchObject({ workspaceId, seq: expect.any(Number) });
        expect(
          frame.arrived.flatMap(
            (arrived: {
              readonly messages: readonly { readonly id: string }[];
            }) => arrived.messages.map((message) => message.id)
          )
        ).toContain(posted.ts);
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

  it.effect(
    "typing reaches other members of that conversation only, never the typist or another org",
    () =>
      Effect.gen(function* () {
        const { call, owner, session, workspaceId } =
          yield* signedInWithBoard("rt-typing");
        const mate = yield* teammate(
          "rt-typing-mate",
          owner,
          workspaceId,
          "U0MAYA",
          ["C0DESIGN"]
        );
        const stranger = yield* signedIn("rt-typing-stranger");
        const design = yield* conversationNamed(call, workspaceId, "design");
        const eng = yield* conversationNamed(call, workspaceId, "eng");
        const mine = yield* openStream("/v1/chat/events", session.jar.header());
        const theirs = yield* openStream(
          "/v1/chat/events",
          mate.session.jar.header()
        );
        const outside = yield* openStream(
          "/v1/chat/events",
          stranger.session.jar.header()
        );
        for (const stream of [mine, theirs, outside]) {
          expect(yield* stream.next).toBe(": connected\nretry: 3000");
        }

        const typing = (who: ApiCall, conversationId: string) =>
          Effect.map(
            who("/v1/realtime/typing", {
              method: "POST",
              body: JSON.stringify({ conversationId }),
            }),
            (response) => response.status
          );

        expect(yield* typing(call, design)).toBe(204);
        expect(named(yield* theirs.next, "typing")).toEqual(
          Option.some({
            workspaceId,
            conversationId: design,
            threadRootId: null,
            memberId: "U0CHARLIE",
          })
        );
        expect(yield* typing(call, eng)).toBe(204);
        expect(yield* typing(mate.call, eng)).toBe(404);
        expect(yield* silent(theirs)).toBe(true);
        expect(yield* silent(mine)).toBe(true);
        expect(yield* silent(outside)).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "an agent status seen in Slack reaches conversation members only, as a named frame",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, session, workspaceId } =
          yield* connectSlack("rt-slack-agent");
        const stranger = yield* signedIn("rt-slack-agent-stranger");
        const mine = yield* openStream("/v1/chat/events", session.jar.header());
        expect(yield* mine.next).toBe(": connected\nretry: 3000");

        const seen = (who: ApiCall, channelId: string) =>
          Effect.map(
            who("/v1/realtime/slack-agent-status", {
              method: "POST",
              body: JSON.stringify({
                workspaceId,
                channelId,
                threadRootId: "1700000000.000100",
                memberId: "UBOT",
                status: "is thinking...",
                loadingMessages: ["Reading the thread"],
                session: false,
                eventAt: 1_700_000_001_000,
              }),
            }),
            (response) => response.status
          );

        expect(yield* seen(call, SLACK.general)).toBe(204);
        expect(named(yield* mine.next, "agent-status")).toEqual(
          Option.some({
            workspaceId,
            conversationId: conversationOf(SLACK.general),
            threadRootId: "1700000000.000100",
            memberId: "UBOT",
            status: "is thinking...",
            loadingMessages: ["Reading the thread"],
            displayName: null,
            session: false,
            eventAt: 1_700_000_001_000,
          })
        );
        expect(yield* seen(call, "C0NOWHERE")).toBe(404);
        expect(yield* seen(stranger.call, SLACK.general)).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "typing seen in Slack reaches the conversation's Avazal members, scoped to its thread",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, session, workspaceId } =
          yield* connectSlack("rt-slack-typing");
        const board = yield* signedInWithBoard("rt-slack-typing-board");
        const stranger = yield* signedIn("rt-slack-typing-stranger");
        const general = conversationOf(SLACK.general);
        const mine = yield* openStream("/v1/chat/events", session.jar.header());
        expect(yield* mine.next).toBe(": connected\nretry: 3000");

        const seen = (
          who: ApiCall,
          body: Record<string, string>,
          workspace: string = workspaceId
        ) =>
          Effect.map(
            who("/v1/realtime/slack-typing", {
              method: "POST",
              body: JSON.stringify({ workspaceId: workspace, ...body }),
            }),
            (response) => response.status
          );

        expect(
          yield* seen(call, {
            channelId: SLACK.general,
            threadRootId: "1700000000.000100",
            memberId: SLACK.bob,
          })
        ).toBe(204);
        expect(named(yield* mine.next, "typing")).toEqual(
          Option.some({
            workspaceId,
            conversationId: general,
            threadRootId: "1700000000.000100",
            memberId: SLACK.bob,
          })
        );
        expect(
          yield* seen(call, { channelId: SLACK.general, memberId: SLACK.bob })
        ).toBe(204);
        expect(named(yield* mine.next, "typing")).toEqual(
          Option.some({
            workspaceId,
            conversationId: general,
            threadRootId: null,
            memberId: SLACK.bob,
          })
        );

        expect(
          yield* seen(call, { channelId: "C0NOWHERE", memberId: SLACK.bob })
        ).toBe(404);
        expect(
          yield* seen(stranger.call, {
            channelId: SLACK.general,
            memberId: SLACK.bob,
          })
        ).toBe(404);
        expect(
          yield* seen(
            board.call,
            { channelId: "C0DESIGN", memberId: "U0MAYA" },
            board.workspaceId
          )
        ).toBe(404);
        expect(yield* silent(mine)).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a heartbeat makes you active for your teammates and returns who you watch",
    () =>
      Effect.gen(function* () {
        const { call, owner, session, workspaceId } =
          yield* signedInWithBoard("rt-presence");
        const mate = yield* teammate(
          "rt-presence-mate",
          owner,
          workspaceId,
          "U0MAYA",
          ["C0DESIGN"]
        );
        const mine = yield* openStream("/v1/chat/events", session.jar.header());
        expect(yield* mine.next).toBe(": connected\nretry: 3000");

        expect(
          states(
            yield* heartbeat(call, workspaceId, [
              "U0MAYA",
              "U0PRIYA",
              "U0NOBODY",
            ])
          )
        ).toEqual({
          U0CHARLIE: "active:avazal",
          U0MAYA: "active:provider",
          U0PRIYA: "away:provider",
        });

        yield* heartbeat(mate.call, workspaceId, []);
        expect(yield* presenceFrom(mine, "U0MAYA")).toMatchObject({
          state: "active",
          source: "avazal",
        });
        expect(states(yield* heartbeat(call, workspaceId, ["U0MAYA"]))).toEqual(
          {
            U0CHARLIE: "active:avazal",
            U0MAYA: "active:avazal",
          }
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "provider presence is polled for watched people at most once a minute",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const { call, session, workspaceId } = yield* connectSlack("rt-poll");
        const stream = yield* openStream(
          "/v1/chat/events",
          session.jar.header()
        );
        expect(yield* stream.next).toBe(": connected\nretry: 3000");
        const polls = Effect.map(
          fake.requests(),
          (requests) =>
            requests.filter((request) => request.method === "users.getPresence")
              .length
        );
        const before = yield* polls;

        expect(
          states(yield* heartbeat(call, workspaceId, [SLACK.bob]))
        ).toEqual({
          U0RTPOLL: "active:avazal",
          [SLACK.bob]: "unknown:provider",
        });
        yield* sync.handle({ _tag: "ChatPollPresence", workspaceId });
        expect(yield* presenceFrom(stream, SLACK.bob)).toMatchObject({
          state: "away",
          source: "provider",
        });
        yield* sync.handle({ _tag: "ChatPollPresence", workspaceId });

        expect((yield* polls) - before).toBe(1);
        expect(
          states(yield* heartbeat(call, workspaceId, [SLACK.bob]))[SLACK.bob]
        ).toBe("away:provider");
      }).pipe(Effect.scoped)
  );

  it.effect("a read made in the provider clears unread on reconcile", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, memberId, refresh, workspaceId } =
        yield* connectSlack("rt-reads");
      yield* fake.setAutoEvents(false);
      const posted = yield* fake.post({
        channel: SLACK.general,
        user: SLACK.bob,
        text: "read me in slack",
      });
      const unread = Effect.map(
        call(`/v1/chat/sidebar?workspaceId=${workspaceId}`),
        (sidebar) =>
          sidebar.body.rows.find(
            (row: { readonly conversation: { readonly externalId: string } }) =>
              row.conversation.externalId === SLACK.general
          )?.unread
      );

      yield* refresh(SLACK.general);
      expect(yield* unread).toBeGreaterThan(0);
      yield* fake.setLastRead(SLACK.general, memberId, posted.ts);
      yield* refresh(SLACK.general);
      expect(yield* unread).toBe(0);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a read made on another Slack client clears unread as soon as its mark is relayed",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, memberId, refresh, workspaceId } =
          yield* connectSlack("rt-read-marked");
        const stranger = yield* signedIn("rt-read-marked-stranger");
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "read me on my phone",
        });
        const unread = Effect.map(
          call(`/v1/chat/sidebar?workspaceId=${workspaceId}`),
          (sidebar) =>
            sidebar.body.rows.find(
              (row: {
                readonly conversation: { readonly externalId: string };
              }) => row.conversation.externalId === SLACK.general
            )?.unread
        );
        const relay = (who: ApiCall, event: unknown) =>
          Effect.map(
            who("/v1/realtime/slack-read-marked", {
              method: "POST",
              body: JSON.stringify({ workspaceId, event }),
            }),
            (response) => response.status
          );

        yield* refresh(SLACK.general);
        expect(yield* unread).toBeGreaterThan(0);
        const mark = yield* fake.markRead(SLACK.general, memberId, posted.ts);
        expect(mark.type).toBe("channel_marked");

        expect(yield* relay(stranger.call, mark)).toBe(404);
        expect(yield* unread).toBeGreaterThan(0);
        expect(yield* relay(call, mark)).toBe(204);
        expect(yield* unread).toBe(0);
      }).pipe(Effect.scoped)
  );
});

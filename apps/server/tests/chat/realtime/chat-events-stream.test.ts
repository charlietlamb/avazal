import { expect } from "bun:test";
import type { ChatEventsShape } from "@avazal/chat/repositories/chat-events";
import type { ChatHintSignal } from "@avazal/chat/services/chat-hints";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Fiber, Option, Stream, TestClock } from "effect";
import {
  type ChangedFrames,
  chatEventStream,
  sharedChangedFrames,
} from "../../../src/routes/chat/events";

const mine = ChatWorkspaceId.make("chws_mine");
const theirs = ChatWorkspaceId.make("chws_theirs");
const empty = ChatWorkspaceId.make("chws_empty");

const changed: ChangedFrames = ({ workspaceId, seq }) =>
  Effect.succeed(
    workspaceId === empty ? [] : [{ workspaceId, seq, events: [], arrived: [] }]
  );

it.effect(
  "the chat stream coalesces per workspace, drops hidden or empty workspaces and names resync",
  () =>
    Effect.gen(function* () {
      const signals: readonly ChatHintSignal[] = [
        { _tag: "Changed", workspaceId: mine, seq: 3 },
        { _tag: "Changed", workspaceId: theirs, seq: 9 },
        { _tag: "Changed", workspaceId: mine, seq: 4 },
        { _tag: "Changed", workspaceId: empty, seq: 5 },
        { _tag: "Resync" },
      ];
      const output = yield* Effect.fork(
        Stream.runCollect(
          chatEventStream(
            Stream.fromIterable(signals).pipe(Stream.concat(Stream.never)),
            (signal) =>
              Effect.succeed(
                signal._tag !== "Changed" || signal.workspaceId !== theirs
              ),
            Effect.succeed("valid" as const),
            changed
          ).pipe(Stream.take(4))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        'data: {"workspaceId":"chws_mine","seq":4,"events":[],"arrived":[]}\n\n',
        "event: resync\ndata: {}\n\n",
        ": ping\n\n",
      ]);
    })
);

it.effect(
  "typing and presence are named events that keep each member apart",
  () =>
    Effect.gen(function* () {
      const conversationId = ConversationId.make("chcv_design");
      const checkedAt = new Date("2026-10-25T12:00:00Z");
      const maya = ExternalId.make("U0MAYA");
      const signals: readonly ChatHintSignal[] = [
        { _tag: "Typing", workspaceId: mine, conversationId, memberId: maya },
        {
          _tag: "Typing",
          workspaceId: mine,
          conversationId,
          memberId: ExternalId.make("U0JIM"),
        },
        { _tag: "Typing", workspaceId: mine, conversationId, memberId: maya },
        {
          _tag: "Presence",
          workspaceId: mine,
          presences: [
            {
              memberId: maya,
              state: "active",
              source: "avazal",
              inCall: false,
              dndUntil: null,
              checkedAt,
            },
          ],
        },
      ];
      const output = yield* Effect.fork(
        Stream.runCollect(
          chatEventStream(
            Stream.fromIterable(signals).pipe(Stream.concat(Stream.never)),
            () => Effect.succeed(true),
            Effect.succeed("valid" as const),
            changed
          ).pipe(Stream.take(5))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(
        Chunk.toReadonlyArray(yield* Fiber.join(output)).slice(1, 4)
      ).toEqual([
        'event: typing\ndata: {"workspaceId":"chws_mine","conversationId":"chcv_design","threadRootId":null,"memberId":"U0MAYA"}\n\n',
        'event: typing\ndata: {"workspaceId":"chws_mine","conversationId":"chcv_design","threadRootId":null,"memberId":"U0JIM"}\n\n',
        'event: presence\ndata: {"workspaceId":"chws_mine","presences":[{"memberId":"U0MAYA","state":"active","source":"avazal","inCall":false,"dndUntil":null,"checkedAt":"2026-10-25T12:00:00.000Z"}]}\n\n',
      ]);
    })
);

it.effect(
  "canvas activity and threaded typing keep their wire shape for deployed clients",
  () =>
    Effect.gen(function* () {
      const signals: readonly ChatHintSignal[] = [
        {
          _tag: "Typing",
          workspaceId: mine,
          conversationId: ConversationId.make("chcv_design"),
          threadRootId: ExternalId.make("1700000000.000100"),
          memberId: ExternalId.make("U0MAYA"),
        },
        {
          _tag: "CanvasActivity",
          workspaceId: mine,
          fileId: ExternalId.make("F0SPEC"),
          memberId: ExternalId.make("U0MAYA"),
        },
        {
          _tag: "CanvasActivity",
          workspaceId: mine,
          fileId: ExternalId.make("F0PLAN"),
        },
      ];
      const output = yield* Effect.fork(
        Stream.runCollect(
          chatEventStream(
            Stream.fromIterable(signals).pipe(Stream.concat(Stream.never)),
            () => Effect.succeed(true),
            Effect.succeed("valid" as const),
            changed
          ).pipe(Stream.take(5))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(
        Chunk.toReadonlyArray(yield* Fiber.join(output)).slice(1, 4)
      ).toEqual([
        'event: typing\ndata: {"workspaceId":"chws_mine","conversationId":"chcv_design","threadRootId":"1700000000.000100","memberId":"U0MAYA"}\n\n',
        'event: canvas\ndata: {"workspaceId":"chws_mine","fileId":"F0SPEC","memberId":"U0MAYA"}\n\n',
        'event: canvas\ndata: {"workspaceId":"chws_mine","fileId":"F0PLAN","memberId":null}\n\n',
      ]);
    })
);

it.effect(
  "ambient changes coalesce per message and reach the client as an ambient event",
  () =>
    Effect.gen(function* () {
      const ambient = (messageId: string): ChatHintSignal => ({
        _tag: "AmbientChanged",
        workspaceId: mine,
        conversationId: ConversationId.make("chcv_support"),
        messageId: ExternalId.make(messageId),
      });
      const output = yield* Effect.fork(
        Stream.runCollect(
          chatEventStream(
            Stream.fromIterable([
              ambient("1700000000.000100"),
              ambient("1700000000.000100"),
              ambient("1700000000.000200"),
            ]).pipe(Stream.concat(Stream.never)),
            () => Effect.succeed(true),
            Effect.succeed("valid" as const),
            changed
          ).pipe(Stream.take(4))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(
        Chunk.toReadonlyArray(yield* Fiber.join(output)).slice(1, 3)
      ).toEqual([
        'event: ambient\ndata: {"workspaceId":"chws_mine","conversationId":"chcv_support","messageId":"1700000000.000100"}\n\n',
        'event: ambient\ndata: {"workspaceId":"chws_mine","conversationId":"chcv_support","messageId":"1700000000.000200"}\n\n',
      ]);
    })
);

it.effect(
  "open streams of one user share a single access check and events read per change, other users read their own",
  () =>
    Effect.gen(function* () {
      const conversationId = ConversationId.make("chcv_design");
      const messageId = ExternalId.make("1700000000.000100");
      let lists = 0;
      let arrivals = 0;
      const events: ChatEventsShape = {
        heads: () => Effect.succeed(new Map([[mine, 199]])),
        list: (_session, _workspaceId, after) =>
          Effect.sync(() => {
            lists++;
            return Option.some({
              events: [
                {
                  seq: after + 1,
                  conversationId,
                  event: {
                    _tag: "message.upserted",
                    conversationId,
                    messageId,
                  },
                  createdAt: new Date("2026-11-29T12:00:00Z"),
                },
              ],
              through: after + 1,
            });
          }),
      };
      const maya = { organizationId: "org_1", userId: "user_maya" };
      const jim = { organizationId: "org_1", userId: "user_jim" };
      const ann = { organizationId: "org_1", userId: "user_ann" };
      let checks = 0;
      const changedFor = yield* sharedChangedFrames(
        events,
        {
          arrived: () =>
            Effect.sync(() => {
              arrivals++;
              return Option.none();
            }),
        },
        (session) =>
          Effect.succeed(() =>
            Effect.sync(() => {
              checks++;
              return session.userId !== ann.userId;
            })
          )
      );
      const streams = yield* Effect.forEach(
        [maya, maya, maya, maya, maya, jim, ann],
        changedFor
      );
      const frames = yield* Effect.forEach(
        streams,
        (changedFrames) =>
          changedFrames({ _tag: "Changed", workspaceId: mine, seq: 200 }),
        { concurrency: "unbounded" }
      );

      expect(frames.map((sent) => sent.length)).toEqual([1, 1, 1, 1, 1, 1, 0]);
      expect({ checks, lists, arrivals }).toEqual({
        checks: 3,
        lists: 2,
        arrivals: 2,
      });

      yield* Effect.forEach(streams, (changedFrames) =>
        changedFrames({ _tag: "Changed", workspaceId: mine, seq: 201 })
      );

      expect({ checks, lists, arrivals }).toEqual({
        checks: 6,
        lists: 4,
        arrivals: 4,
      });
    })
);

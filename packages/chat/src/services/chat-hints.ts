import { Listener } from "@avazal/db-client/listener";
import type { ChatHint } from "@avazal/schema/chat/chat";
import {
  Context,
  Effect,
  Layer,
  Option,
  PubSub,
  Runtime,
  Schema,
  type Scope,
  Stream,
} from "effect";
import {
  CHAT_REALTIME_CHANNEL,
  ChatEventsNotice,
  RealtimeNotice,
  type RealtimeSignal,
} from "../domain/realtime";
import { CHAT_EVENTS_CHANNEL } from "../repositories/chat-events";
import {
  NOTICE_RELEASE_CHANNEL,
  NoticeRelease,
} from "../repositories/notices/notice-claims";

export type ChatHintSignal =
  | Extract<ChatHint, { _tag: "Changed" | "Resync" }>
  | RealtimeSignal;

type Published =
  | ({ readonly _tag: "Notification" } & ChatEventsNotice)
  | RealtimeNotice
  | { readonly _tag: "Resync" };

const RESYNC: Published = { _tag: "Resync" };

const decodeNotification = Schema.decodeUnknownOption(ChatEventsNotice);
const decodeRealtime = Schema.decodeUnknownOption(RealtimeNotice);

const decodeFrom = (
  channel: string,
  payload: string | undefined
): Option.Option<Published> =>
  channel === CHAT_REALTIME_CHANNEL
    ? decodeRealtime(payload)
    : Option.map(decodeNotification(payload), (notification) => ({
        _tag: "Notification" as const,
        ...notification,
      }));
const decodeRelease = Schema.decodeUnknownOption(NoticeRelease);
const HINT_BUFFER = 1024;

export interface ChatHintsShape {
  readonly noticeReleases: (
    organizationId: string,
    userId: string
  ) => Effect.Effect<Stream.Stream<string>, never, Scope.Scope>;
  readonly subscribe: (
    organizationId: string
  ) => Effect.Effect<Stream.Stream<ChatHintSignal>, never, Scope.Scope>;
  readonly subscribeAll: Effect.Effect<
    Stream.Stream<ChatHintSignal>,
    never,
    Scope.Scope
  >;
}

export class ChatHints extends Context.Tag("@avazal/chat/ChatHints")<
  ChatHints,
  ChatHintsShape
>() {}

const signalFor =
  (organizationId?: string) =>
  (hint: Published): Option.Option<ChatHintSignal> => {
    if (!("organizationId" in hint)) {
      return Option.some(hint);
    }
    if (
      organizationId !== undefined &&
      hint.organizationId !== organizationId
    ) {
      return Option.none();
    }
    if ("signal" in hint) {
      return Option.some(hint.signal);
    }
    return Option.some({
      _tag: "Changed",
      workspaceId: hint.workspaceId,
      seq: hint.seq,
    });
  };

export const ChatHintsLive = Layer.scoped(
  ChatHints,
  Effect.gen(function* () {
    const listener = yield* Listener;
    const hub = yield* PubSub.sliding<Published>(HINT_BUFFER);
    const releases =
      yield* PubSub.sliding<typeof NoticeRelease.Type>(HINT_BUFFER);
    const runtime = yield* Effect.runtime<never>();
    const publish = (channel: string, payload: string | undefined) => {
      if (channel === NOTICE_RELEASE_CHANNEL) {
        Option.map(decodeRelease(payload), (release) =>
          Runtime.runFork(runtime)(PubSub.publish(releases, release))
        );
        return;
      }
      Option.map(decodeFrom(channel, payload), (hint) =>
        Runtime.runFork(runtime)(PubSub.publish(hub, hint))
      );
    };

    yield* listener.listen({
      channels: [
        CHAT_EVENTS_CHANNEL,
        CHAT_REALTIME_CHANNEL,
        NOTICE_RELEASE_CHANNEL,
      ],
      onNotification: publish,
      onReconnect: PubSub.publish(hub, RESYNC),
    });

    const subscribe = (organizationId?: string) =>
      Effect.map(PubSub.subscribe(hub), (queue) =>
        Stream.fromQueue(queue).pipe(
          Stream.filterMap(signalFor(organizationId))
        )
      );

    const noticeReleases: ChatHintsShape["noticeReleases"] = (
      organizationId,
      userId
    ) =>
      Effect.map(PubSub.subscribe(releases), (queue) =>
        Stream.fromQueue(queue).pipe(
          Stream.filter(
            (release) =>
              release.organizationId === organizationId &&
              release.userId === userId
          ),
          Stream.map((release) => release.noticeId)
        )
      );
    return ChatHints.of({
      noticeReleases,
      subscribe,
      subscribeAll: subscribe(),
    });
  })
);

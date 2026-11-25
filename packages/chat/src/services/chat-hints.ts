import { DatabaseConfig } from "@avazal/db/config";
import { listenChannels } from "@avazal/db/listen";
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
const HINT_BUFFER = 1024;

export interface ChatHintsShape {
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
    const config = yield* DatabaseConfig;
    const hub = yield* PubSub.sliding<Published>(HINT_BUFFER);
    const runtime = yield* Effect.runtime<never>();
    const publish = (channel: string, payload: string | undefined) =>
      Option.match(decodeFrom(channel, payload), {
        onNone: () => undefined,
        onSome: (hint) => Runtime.runFork(runtime)(PubSub.publish(hub, hint)),
      });

    yield* listenChannels({
      url: config.url,
      channels: [CHAT_EVENTS_CHANNEL, CHAT_REALTIME_CHANNEL],
      label: "chat hint",
      onNotification: publish,
      onReconnect: PubSub.publish(hub, RESYNC),
    });

    const subscribe = (organizationId?: string) =>
      Effect.map(PubSub.subscribe(hub), (queue) =>
        Stream.fromQueue(queue).pipe(
          Stream.filterMap(signalFor(organizationId))
        )
      );

    return ChatHints.of({ subscribe, subscribeAll: subscribe() });
  })
);

import { DatabaseConfig, listenUrl } from "@avazal/db/config";
import type { ChatHint } from "@avazal/schema/chat";
import { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  Context,
  Deferred,
  Effect,
  Layer,
  Option,
  PubSub,
  Redacted,
  Runtime,
  Schedule,
  Schema,
  type Scope,
  Stream,
} from "effect";
import { Client } from "pg";
import {
  CHAT_REALTIME_CHANNEL,
  RealtimeNotice,
  type RealtimeSignal,
} from "../domain/realtime";
import { CHAT_EVENTS_CHANNEL } from "../repositories/chat-events";

const Notification = Schema.parseJson(
  Schema.Struct({
    workspaceId: ChatWorkspaceId,
    organizationId: Schema.String,
    seq: Schema.Number,
  })
);
type Notification = typeof Notification.Type;

export type ChatHintSignal =
  | Extract<ChatHint, { _tag: "Changed" | "Resync" }>
  | RealtimeSignal;

type Published =
  | ({ readonly _tag: "Notification" } & Notification)
  | RealtimeNotice
  | { readonly _tag: "Resync" };

const RESYNC: Published = { _tag: "Resync" };

const decodeNotification = Schema.decodeUnknownOption(Notification);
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
}

export class ChatHints extends Context.Tag("@avazal/chat/ChatHints")<
  ChatHints,
  ChatHintsShape
>() {}

const signalFor =
  (organizationId: string) =>
  (hint: Published): Option.Option<ChatHintSignal> => {
    if (!("organizationId" in hint)) {
      return Option.some(hint);
    }
    if (hint.organizationId !== organizationId) {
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
    const listening = yield* Deferred.make<void>();
    const publish = (channel: string, payload: string | undefined) =>
      Option.match(decodeFrom(channel, payload), {
        onNone: () => undefined,
        onSome: (hint) => Runtime.runFork(runtime)(PubSub.publish(hub, hint)),
      });

    const listen = Effect.acquireRelease(
      Effect.promise(async () => {
        const client = new Client({
          connectionString: Redacted.value(listenUrl(config.url)),
        });
        await client.connect();
        client.on("notification", (message) =>
          publish(message.channel, message.payload)
        );
        await client.query(`LISTEN ${CHAT_EVENTS_CHANNEL}`);
        await client.query(`LISTEN ${CHAT_REALTIME_CHANNEL}`);
        return client;
      }),
      (client) => Effect.promise(() => client.end()).pipe(Effect.ignore)
    ).pipe(
      Effect.tap(() =>
        Effect.flatMap(Deferred.succeed(listening, undefined), (first) =>
          first ? Effect.void : PubSub.publish(hub, RESYNC)
        )
      ),
      Effect.flatMap((client) =>
        Effect.async<never, Error>((resume) => {
          client.on("error", (error) => resume(Effect.fail(error)));
          client.on("end", () => resume(Effect.fail(new Error("ended"))));
        })
      ),
      Effect.scoped
    );

    yield* Effect.forkScoped(
      listen.pipe(
        Effect.tapError(() => Effect.logWarning("chat hint listener lost")),
        Effect.retry(Schedule.spaced("1 second"))
      )
    );
    yield* Deferred.await(listening);

    return ChatHints.of({
      subscribe: (organizationId) =>
        Effect.map(PubSub.subscribe(hub), (queue) =>
          Stream.fromQueue(queue).pipe(
            Stream.filterMap(signalFor(organizationId))
          )
        ),
    });
  })
);

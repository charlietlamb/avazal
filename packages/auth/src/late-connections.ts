import { Context, Deferred, Duration, Effect, Layer } from "effect";
import {
  type ConnectionRef,
  Connections,
  type ConnectionsShape,
  TokenUnavailable,
} from "./connections";

const BIND_WAIT = Duration.seconds(5);

export class ConnectionsSlot extends Context.Tag(
  "@avazal/auth/ConnectionsSlot"
)<ConnectionsSlot, Deferred.Deferred<ConnectionsShape>>() {}

export const ConnectionsSlotLive = Layer.effect(
  ConnectionsSlot,
  Deferred.make<ConnectionsShape>()
);

export const LateConnectionsLive = Layer.effect(
  Connections,
  Effect.map(ConnectionsSlot, (slot) => {
    const bound = Deferred.await(slot).pipe(
      Effect.timeoutFail({
        duration: BIND_WAIT,
        onTimeout: () =>
          new TokenUnavailable({ reason: "connections not bound yet" }),
      })
    );
    const late =
      (
        pick: (connections: ConnectionsShape) => ConnectionsShape["accessToken"]
      ) =>
      (ref: ConnectionRef) =>
        Effect.flatMap(bound, (connections) => pick(connections)(ref));
    return Connections.of({
      accessToken: late((connections) => connections.accessToken),
      refreshAccessToken: late((connections) => connections.refreshAccessToken),
    });
  })
);

export const BindConnectionsLive = Layer.effectDiscard(
  Effect.gen(function* () {
    const slot = yield* ConnectionsSlot;
    yield* Deferred.succeed(slot, yield* Connections);
  })
);

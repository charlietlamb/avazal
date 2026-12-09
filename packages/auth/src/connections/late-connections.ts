import { Context, Deferred, Duration, Effect, Layer, Option } from "effect";
import {
  type ConnectionRef,
  Connections,
  type ConnectionsShape,
  type CredentialPin,
  TokenUnavailable,
} from "./connections";

const BIND_WAIT = Duration.seconds(5);

class ConnectionsSlot extends Context.Tag("@avazal/auth/ConnectionsSlot")<
  ConnectionsSlot,
  Deferred.Deferred<ConnectionsShape>
>() {}

type TokenMethod = keyof ConnectionsShape;

const lateConnections = (
  slot: Deferred.Deferred<ConnectionsShape>
): ConnectionsShape => {
  const waiting = Deferred.await(slot).pipe(
    Effect.timeoutFail({
      duration: BIND_WAIT,
      onTimeout: () =>
        new TokenUnavailable({ reason: "connections not bound yet" }),
    })
  );
  const bound = Deferred.poll(slot).pipe(
    Effect.flatMap(Option.getOrElse(() => waiting))
  );
  const late =
    (method: TokenMethod) => (ref: ConnectionRef, pin?: CredentialPin) =>
      Effect.flatMap(bound, (connections) => connections[method](ref, pin));
  return Connections.of({
    accessToken: late("accessToken"),
    refreshAccessToken: late("refreshAccessToken"),
    refreshToken: late("refreshToken"),
  });
};

export const LateConnectionsLive = Layer.effectContext(
  Effect.map(Deferred.make<ConnectionsShape>(), (slot) =>
    Context.make(ConnectionsSlot, slot).pipe(
      Context.add(Connections, lateConnections(slot))
    )
  )
);

export const BindConnectionsLive = Layer.effectDiscard(
  Effect.gen(function* () {
    const slot = yield* ConnectionsSlot;
    yield* Deferred.succeed(slot, yield* Connections);
  })
);

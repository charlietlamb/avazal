import { Context, type Effect, type Scope } from "effect";

export interface ListenOptions {
  readonly channels: readonly string[];
  readonly onNotification: (
    channel: string,
    payload: string | undefined
  ) => void;
  readonly onReconnect: Effect.Effect<void>;
}

export class Listener extends Context.Tag("@avazal/db-client/Listener")<
  Listener,
  {
    readonly listen: (
      options: ListenOptions
    ) => Effect.Effect<void, never, Scope.Scope>;
  }
>() {}

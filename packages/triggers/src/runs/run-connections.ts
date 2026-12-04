import { Context, type Effect } from "effect";

export interface RunConnectionsShape {
  readonly mark: (
    connectionId: string,
    status: "broken"
  ) => Effect.Effect<void>;
}

export class RunConnections extends Context.Tag(
  "@avazal/triggers/RunConnections"
)<RunConnections, RunConnectionsShape>() {}

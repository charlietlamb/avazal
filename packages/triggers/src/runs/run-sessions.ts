import type { SessionClient } from "@avazal/harnesses/harness";
import { Context, type Effect, type Option } from "effect";
import type { WatchedRun } from "./watched-run";

export interface RunSessionsShape {
  readonly sessionOf: (
    run: WatchedRun
  ) => Effect.Effect<Option.Option<SessionClient>>;
}

export class RunSessions extends Context.Tag("@avazal/triggers/RunSessions")<
  RunSessions,
  RunSessionsShape
>() {}
